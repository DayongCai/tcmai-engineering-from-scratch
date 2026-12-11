#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
scripts/build_zhenduan_scan_text.py —— 把《中医诊断学（第五版）》扫描件变成可回查的底本层

来源：本机桌面 `02-中医诊断学（第五版）(1).pdf`（214 页，无文本层，FreePic2Pdf 扫描件）。
结构：**取 PDF 书签**（318 条，四级：章 / 节 / 小节 / 四级），不靠 OCR 猜标题。
正文：先由 scratch/zhenduan_ocr.py 渲染 250 dpi + RapidOCR（det_limit_side_len=2000）逐页落 JSON，
      本脚本只做版面→行→段、并按书签页码把段落归到最深的那个节点上。

产物（与现有 standards/zhenduan/底本.json 并存，不覆盖）：
  standards/zhenduan/底本-邓铁涛第五版.json   四级树 + 段落
  standards/zhenduan/units-邓铁涛第五版.json  逐四级单元的 locator / body / hanzi

用法：
  python scripts/build_zhenduan_scan_text.py            # 构建
  python scripts/build_zhenduan_scan_text.py --report   # 只打印结构与每章字数，不写文件
"""
from __future__ import annotations

import argparse, hashlib, io, json, os, re, sys
from collections import OrderedDict

import pymupdf

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PDF = os.path.join(ROOT, 'standards', 'zhenduan', 'sources', '中医诊断学（第五版）.pdf')
ARCHIVE = os.path.join(ROOT, 'standards', 'zhenduan', 'sources', '中医诊断学（第五版）.pdf')
OCR_DIR = os.path.join(ROOT, 'scratch', 'zhenduan_ocr', 'ocr')
OUT_BEN = os.path.join(ROOT, 'standards', 'zhenduan', '底本-邓铁涛第五版.json')
OUT_UNITS = os.path.join(ROOT, 'standards', 'zhenduan', 'units-邓铁涛第五版.json')
FIRST_BODY, LAST_BODY = 10, 214

HAN = re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]')
CHAP_RE = re.compile(r'^(\d+)\.\s*(.+)$')
SEC_RE = re.compile(r'^(\d+\.\d+)\s*(.+)$')
SUB_RE = re.compile(r'^(\d+\.\d+\.\d+)\s*(.+)$')
ITEM_RE = re.compile(r'^(\d+\.\d+\.\d+\.\d+)\s*(.+)$')


# OCR 形近字校正表：只收「同一词在不同页反复认错、且错字在原语境中不成立」的条目。
# 每条都可回查：在 250 dpi 原页上「目睛/胞睑/眼睑」印的是「睛/睑」，OCR 认成「晴/脸」。
# 不做任何语义润色，只换字形；替换次数写进底本 metadata，便于复核。
CORRECTIONS = [
    ('目晴', '目睛'),   # 目睛正圆 / 目睛微定
    ('胞脸', '胞睑'),   # 胞睑失养
    ('眼脸', '眼睑'),   # 眼睑下垂
    ('脸废', '睑废'),   # 睑废（上睑下垂）
]


def apply_corrections(text: str, stats: dict) -> str:
    for bad, good in CORRECTIONS:
        n = text.count(bad)
        if n:
            stats[bad + '→' + good] = stats.get(bad + '→' + good, 0) + n
            text = text.replace(bad, good)
    return text


def hanzi(s: str) -> int:
    return len(HAN.findall(s or ''))


def sha256_file(p: str) -> str:
    h = hashlib.sha256()
    with open(p, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


# ── 1. 书签 → 四级树 ────────────────────────────────────────
def load_toc():
    d = pymupdf.open(PDF)
    ent = []
    for level, title, page in d.get_toc():
        t = title.replace('\x00', '').strip()
        if not t:
            continue
        ent.append({'level': level, 'title': t, 'page': page})
    return ent


def build_tree(toc):
    chapters = []
    ch = sec = sub = None
    for e in toc:
        t = e['title']
        if e['level'] == 1:
            m = CHAP_RE.match(t)
            if not m:
                continue  # 封面/书名/版权/前言/目录
            ch = {'no': m.group(1), 'title': m.group(2).strip(), 'start': e['page'], 'secs': []}
            chapters.append(ch)
            sec = sub = None
        elif e['level'] == 2 and ch:
            m = SEC_RE.match(t)
            if not m:
                continue
            sec = {'no': m.group(1), 'title': m.group(2).strip(), 'start': e['page'], 'subs': [], 'paras': []}
            ch['secs'].append(sec)
            sub = None
        elif e['level'] == 3 and sec:
            m = SUB_RE.match(t)
            if not m:
                continue
            sub = {'no': m.group(1), 'title': m.group(2).strip(), 'start': e['page'], 'items': [], 'paras': []}
            sec['subs'].append(sub)
        elif e['level'] == 4 and sub:
            m = ITEM_RE.match(t)
            if not m:
                continue
            sub['items'].append({'no': m.group(1), 'title': m.group(2).strip(), 'start': e['page']})
    # 计算结束页：按同一章内「小节序列」铺满章节范围——
    # 兄弟节点可能共用同一张起始页（如 2.3.1–2.3.4 都从 p56 起），
    # 用「下一个同级起始页 − 1」会让 start > end，那几页就没人认领（实测 50 页、5.6 万字丢失）。
    # 正确做法：先铺满，再逐节点取「下一个不同起始页 − 1」，并保证 end ≥ start。
    # 先定章范围：下一章起始页 − 1，最后一章到末页
    for i, c in enumerate(chapters):
        c['end'] = (chapters[i + 1]['start'] - 1) if i + 1 < len(chapters) else LAST_BODY
        if c['end'] < c['start']:
            c['end'] = c['start']
    for c in chapters:
        subs = [u for sec in c['secs'] for u in sec['subs']]
        subs.sort(key=lambda u: u['start'])
        for i, u in enumerate(subs):
            nxt = next((v['start'] for v in subs[i + 1:] if v['start'] > u['start']), None)
            u['end'] = (min(nxt - 1, c['end']) if nxt else c['end'])
            if u['end'] < u['start']:
                u['end'] = u['start']
            items = sorted(u['items'], key=lambda it: it['start'])
            for j, it in enumerate(items):
                nxt2 = next((v['start'] for v in items[j + 1:] if v['start'] > it['start']), None)
                it['end'] = (min(nxt2 - 1, u['end']) if nxt2 else u['end'])
                if it['end'] < it['start']:
                    it['end'] = it['start']
        # 节的结束页：按「同章内下一节起始 − 1」铺满，不被小节 end 卡死——
        # 书里有的节不分小节（第1章 1.1/1.3/1.4），它们的正文只能靠节级范围承载。
        secs = sorted(c['secs'], key=lambda s: s['start'])
        for i, sec in enumerate(secs):
            nxt = next((s['start'] for s in secs[i + 1:] if s['start'] > sec['start']), None)
            sec_end = min(nxt - 1, c['end']) if nxt else c['end']
            sec['end'] = min(c['end'], max(sec_end, sec['start'],
                                           max((u['end'] for u in sec['subs']), default=sec['start'])))
    return chapters


# ── 2. 版面 → 行 → 段 ───────────────────────────────────────
def page_paragraphs(page: int):
    f = os.path.join(OCR_DIR, 'p%03d.json' % page)
    if not os.path.exists(f):
        return []
    items = json.load(io.open(f, encoding='utf-8'))['items']
    boxes = [b for b in items if b['y0'] > 230 and b['y0'] < 2820]  # 去页眉页码、页脚
    boxes.sort(key=lambda b: (b['y0'], b['x0']))
    # 行聚合
    lines = []
    for b in boxes:
        yc = (b['y0'] + b['y1']) / 2
        placed = False
        for ln in lines:
            if abs(ln['yc'] - yc) <= 14:
                ln['boxes'].append(b)
                ln['yc'] = (ln['yc'] + yc) / 2
                placed = True
                break
        if not placed:
            lines.append({'yc': yc, 'boxes': [b]})
    lines.sort(key=lambda l: l['yc'])
    paras, cur = [], []
    for ln in lines:
        ln['boxes'].sort(key=lambda b: b['x0'])
        text = ''.join(b['text'] for b in ln['boxes']).strip()
        if not text:
            continue
        x_left = ln['boxes'][0]['x0']
        indent = x_left > 330          # 首行缩进 ≈2 字
        if indent and cur:
            paras.append(''.join(cur)); cur = []
        cur.append(text)
    if cur:
        paras.append(''.join(cur))
    return [p for p in paras if hanzi(p) >= 8]


def tidy(s: str) -> str:
    s = s.replace('·', '.').replace('·', '.')
    s = re.sub(r'\s+', '', s)
    s = s.replace(',', '，').replace(';', '；').replace(':', '：')
    s = s.replace('(', '（').replace(')', '）')
    return s


# ── 3. 段落归位 ─────────────────────────────────────────────
CORR_STATS = {}


def assign(chapters):
    """整页切段后，按「页内出现的小节标题」把段落分给对应小节。

    一页常常同时跨 2–4 个小节（书签页码只精确到页），早先「整页只给最后命中那个小节」
    会让同页的前几个小节 0 字。这里改为：候选=覆盖该页的所有小节，按出现顺序，
    每段先看是否含某候选标题（或编号），命中就切；否则归给「最近开始且尚未结束」的那个。
    """
    for page in range(FIRST_BODY, LAST_BODY + 1):
        paras = [apply_corrections(tidy(x), CORR_STATS) for x in page_paragraphs(page)]
        if not paras:
            continue
        cands = []
        for c in chapters:
            if not (c['start'] <= page <= c['end']):
                continue
            for sec in c['secs']:
                if not sec['subs']:
                    # 书里这一节不分小节（第1章 1.1/1.3/1.4 等）：整节当落位目标，正文进 sec['paras']
                    if sec['start'] <= page <= sec.get('end', sec['start']):
                        cands.append(sec)
                    continue
                for u in sec['subs']:
                    if u['start'] <= page <= u['end']:
                        cands.append(u)
        if not cands:
            continue
        cands.sort(key=lambda u: (u['start'], u['no']))
        started = [u for u in cands if u['start'] <= page]
        cur = started[-1] if started else cands[0]
        for text in paras:
            hit = None
            for u in cands:
                t = u['title'].replace(' ', '')
                if len(t) >= 3 and t in text.replace(' ', ''):
                    hit = u
                    break
                if u['no'] in text:
                    hit = u
                    break
            if hit:
                cur = hit
            if cur.get('items'):
                items = sorted(cur['items'], key=lambda it: it['start'])
                tgt = next((it for it in items if it['start'] <= page <= it['end']), items[-1])
                for it in items:
                    if it['no'] in text or (len(it['title']) >= 3 and it['title'] in text):
                        tgt = it
                        break
                tgt.setdefault('paras', []).append(text)
            else:
                cur['paras'].append(text)


def counts(chapters):
    n_sec = n_sub = n_item = n_para = 0
    hanzi_total = 0
    for c in chapters:
        for s in c['secs']:
            n_sec += 1
            if not s['subs']:
                n_para += len(s.get('paras') or [])
                hanzi_total += sum(hanzi(p) for p in (s.get('paras') or []))
            for u in s['subs']:
                n_sub += 1
                n_para += len(u['paras'])
                hanzi_total += sum(hanzi(p) for p in u['paras'])
                for it in u['items']:
                    n_item += 1
                    n_para += len(it.get('paras') or [])
                    hanzi_total += sum(hanzi(p) for p in (it.get('paras') or []))
    return {'chapters': len(chapters), 'secs': n_sec, 'subs': n_sub, 'items': n_item,
            'paras': n_para, 'hanzi': hanzi_total}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()

    toc = load_toc()
    chapters = build_tree(toc)
    assign(chapters)
    c = counts(chapters)

    print('书签 %d 条 · 章 %d · 节 %d · 小节 %d · 四级 %d · 段 %d · 汉字 %s'
          % (len(toc), c['chapters'], c['secs'], c['subs'], c['items'], c['paras'], f"{c['hanzi']:,}"))
    for ch in chapters:
        h = sum(hanzi(p) for s in ch['secs'] for u in s['subs'] for p in u['paras']) + \
            sum(hanzi(p) for s in ch['secs'] for u in s['subs'] for it in u['items'] for p in (it.get('paras') or []))
        print('  第%s章 %s · 小节 %d · %s 汉字' % (ch['no'], ch['title'], len(ch['secs']), f'{h:,}'))
    if a.report:
        return

    os.makedirs(os.path.dirname(ARCHIVE), exist_ok=True)
    if not os.path.exists(ARCHIVE):
        import shutil
        shutil.copy2(PDF, ARCHIVE)
    sha = sha256_file(ARCHIVE)

    ben = OrderedDict()
    ben['book'] = '中医诊断学'
    ben['edition'] = '第五版（高等医药院校教材，供中医、针灸专业用）'
    ben['author'] = '邓铁涛 主编'
    ben['note'] = ('扫描件（214 页，无文本层）经 250 dpi 渲染 + RapidOCR 识别；'
                   '结构取自 PDF 书签（318 条四级目录），正文按书签页码归位。')
    ben['source'] = OrderedDict([
        ('path', ARCHIVE.replace(ROOT + os.sep, '').replace(os.sep, '/')),
        ('origin', '本机桌面 02-中医诊断学（第五版）(1).pdf'),
        ('bytes', os.path.getsize(ARCHIVE)),
        ('sha256', sha),
        ('pages', 214),
        ('script', 'scripts/build_zhenduan_scan_text.py'),
    ])
    ben['numbering'] = '章-节-小节-四级 四级编号取自书签；引用写「教材·第N章·N.M.K」'
    ben['ocrCorrections'] = OrderedDict([('rule', '仅同一词反复认错的形近字，逐条在原页核对过'), ('applied', CORR_STATS)])
    ben['counts'] = c
    ben['chapters'] = [
        OrderedDict([
            ('no', ch['no']), ('title', ch['title']),
            ('secs', [
                OrderedDict([
                    ('no', s['no']), ('title', s['title']),
                    ('paras', s.get('paras') or []),
                    ('subs', [
                        OrderedDict([
                            ('no', u['no']), ('title', u['title']),
                            ('paras', u['paras']),
                            ('items', [OrderedDict([('no', it['no']), ('title', it['title']),
                                                    ('paras', it.get('paras') or [])]) for it in u['items']]),
                        ]) for u in s['subs']
                    ]),
                ]) for s in ch['secs']
            ]),
        ]) for ch in chapters
    ]
    io.open(OUT_BEN, 'w', encoding='utf-8', newline='\n').write(json.dumps(ben, ensure_ascii=False, indent=1) + '\n')

    units = []
    for ch in chapters:
        for s in ch['secs']:
            if not s['subs']:
                # 书里这一节不分小节：出「节单元」，locator 用两级号（教材·第1章·1.1），
                # 这样该节正文不再无主，也不会被别的节挤掉。
                body = '\n'.join(s.get('paras') or [])
                if hanzi(body) >= 50:
                    units.append(OrderedDict([
                        ('chapter', ch['no']), ('chapterTitle', '第%s章 %s' % (ch['no'], ch['title'])),
                        ('sec', s['title']), ('sub', s['no']), ('title', s['title']),
                        ('locator', '教材·第%s章·%s' % (ch['no'], s['no'])), ('body', body),
                        ('hanzi', hanzi(body)), ('items', []),
                    ]))
            for u in s['subs']:
                body = '\n'.join(u['paras']) if u['paras'] else '\n'.join(
                    p for it in u['items'] for p in (it.get('paras') or []))
                loc = '教材·第%s章·%s' % (ch['no'], u['no'])
                units.append(OrderedDict([
                    ('chapter', ch['no']), ('chapterTitle', '第%s章 %s' % (ch['no'], ch['title'])),
                    ('sec', s['title']), ('sub', u['no']), ('title', u['title']),
                    ('locator', loc), ('body', body), ('hanzi', hanzi(body)),
                    ('items', [OrderedDict([('no', it['no']), ('title', it['title'])]) for it in u['items']]),
                ]))
    uj = OrderedDict([
        ('source', OrderedDict([('file', 'standards/zhenduan/底本-邓铁涛第五版.json'), ('sha256', sha),
                                ('script', 'scripts/build_zhenduan_scan_text.py')])),
        ('basis', OrderedDict([('unit', '一小节一单元（章=底本章，节=底本节，小节=单元；四级仅作条目）'),
                               ('locator', '教材·第N章·N.M.K，与底本四级编号一致，可逐字回查'),
                               ('origin', '扫描件 OCR，非工作簿录入；OCR 噪声按原文保留，不做润色')])),
        ('counts', OrderedDict([('chapters', c['chapters']), ('secs', c['secs']), ('subs', c['subs']),
                                ('items', c['items']), ('units', len(units)), ('hanzi', c['hanzi'])])),
        ('units', units),
    ])
    io.open(OUT_UNITS, 'w', encoding='utf-8', newline='\n').write(json.dumps(uj, ensure_ascii=False, indent=1) + '\n')
    print('→', os.path.relpath(OUT_BEN, ROOT))
    print('→', os.path.relpath(OUT_UNITS, ROOT))


if __name__ == '__main__':
    main()
