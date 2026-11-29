#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scripts/build_units_from_zhengwen.py —— 把「章/节/正文」三行的 xlsx 母本转成底本层 + 单元层

适用母本形态（本库 E:/textbooks 的智能系几本都是这种）：
  · 每章一个 sheet，首两行是章标题与表头；
  · 行类型列为「章 / 节 / 正文」（部分书还有「图 / 表 / 公式」）；
  · 「正文」行逐段落，一段即一个单元。

切分口径与全库一致：**一节一单元组，一段一单元**；locator 记「教材·第N章·X.Y.Z」，
可逐字回查母本；unit.body 保留原文，不改写。

产出（standards/<std>/）：
  底本.json   —— 章→节→段 的骨架 + 计数 + 源文件 sha256
  units.json  —— 扁平单元层（chapter / sec / sub / title / locator / body / hanzi / source）

用法：
  python scripts/build_units_from_zhengwen.py --book "E:/textbooks/qhzy-中医知识树.xlsx" --std knowledge-tree
  python scripts/build_units_from_zhengwen.py --book ... --std ... --check
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re

import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANZI = re.compile(r"[\u4e00-\u9fff]")


def hanzi(s):
    return len(HANZI.findall(s or ""))


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def _mk(lines, sec_no, sec_title, idx):
    sub = f'{sec_no}.{idx}' if sec_no else f'{idx}'
    return {'sec': sec_no, 'secTitle': sec_title or '',
            'sub': sub, 'title': '', 'body': '\n'.join(lines)}


def parse(book_path):
    wb = openpyxl.load_workbook(book_path, read_only=True, data_only=True)
    chapters = []
    for name in wb.sheetnames:
        if not re.match(r'^第.+章', name.strip()):
            continue
        ws = wb[name]
        cur = None          # 当前章
        sec = None          # 当前节
        sec_no = ''
        sec_title = ''
        subs = []
        idx_in_sec = 0
        pending = []        # 连续「表格」行合并成一个单元
        for row in ws.iter_rows(values_only=True):
            cells = [('' if c is None else str(c)).strip() for c in row]
            cells = [c for c in cells if c]
            if len(cells) < 2:
                continue
            kind, text = cells[0], cells[-1]
            if kind in ('章',):
                if pending:
                    idx_in_sec += 1
                    subs.append(_mk(pending, sec_no, sec_title, idx_in_sec)); pending = []
                cur = text or name
            elif kind in ('节',):
                if pending:
                    idx_in_sec += 1
                    subs.append(_mk(pending, sec_no, sec_title, idx_in_sec)); pending = []
                sec = text
                m = re.match(r'^([0-9]+(?:\.[0-9]+)*)\s*(.*)$', text)
                if m:
                    sec_no, sec_title = m.group(1), m.group(2)
                else:
                    sec_title = text
                idx_in_sec = 0
            elif kind in ('正文', '图', '表', '公式'):
                if pending:
                    idx_in_sec += 1
                    subs.append(_mk(pending, sec_no, sec_title, idx_in_sec))
                    pending = []
                if not text:
                    continue
                idx_in_sec += 1
                subs.append(_mk([text], sec_no, sec_title, idx_in_sec))
            elif kind in ('表格', '表格行'):
                if text:
                    pending.append(text)
        if pending:
            idx_in_sec += 1
            subs.append(_mk(pending, sec_no, sec_title, idx_in_sec))
        if subs or cur:
            chapters.append({
                'no': len(chapters) + 1,
                'title': cur or name.strip(),
                'sheet': name.strip(),
                'sections': [
                    {'no': s_no, 'title': s_title,
                     'units': [u for u in subs if u['sec'] == s_no]}
                    for (s_no, s_title) in sorted({(u['sec'], u['secTitle']) for u in subs})
                ] if subs else [],
                'units': subs,
                'hanzi': sum(hanzi(u['body']) for u in subs),
            })
    wb.close()
    return chapters


def build(book_path, std):
    chapters = parse(book_path)
    units = []
    for ch in chapters:
        for u in ch['units']:
            loc = f"教材·第{ch['no']}章·{u['sub']}"
            units.append({
                'chapter': ch['no'], 'chapterTitle': ch['title'],
                'sec': u['sec'], 'sub': u['sub'], 'title': u['title'],
                'locator': loc, 'body': u['body'],
                'hanzi': hanzi(u['body']),
                'source': f"{os.path.basename(book_path)}:教材·第{ch['no']}章·{u['sub']}",
            })
    diben = {
        '$generated': 'python scripts/build_units_from_zhengwen.py',
        'source': {
            'file': os.path.basename(book_path),
            'path': book_path.replace('\\', '/'),
            'sha256': sha256_of(book_path),
            'shape': '每章一 sheet；行类型为 章/节/正文',
        },
        'counts': {
            'chapters': len(chapters), 'units': len(units),
            'hanzi': sum(u['hanzi'] for u in units),
        },
        'chapters': [
            {'no': c['no'], 'title': c['title'], 'sheet': c['sheet'],
             'sections': [{'no': s['no'], 'title': s['title'], 'units': len(s['units'])}
                          for s in c['sections']],
             'units': len(c['units']), 'hanzi': c['hanzi']}
            for c in chapters
        ],
    }
    udoc = {
        '$generated': 'python scripts/build_units_from_zhengwen.py',
        'note': '一段一单元；locator 为「教材·第N章·X.Y.Z」，逐字回查底本。',
        'counts': diben['counts'],
        'chapters': [{'no': c['no'], 'title': c['title'], 'units': len(c['units'])}
                     for c in chapters],
        'units': units,
    }
    return diben, udoc


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--book', required=True)
    ap.add_argument('--std', required=True)
    ap.add_argument('--check', action='store_true')
    a = ap.parse_args()

    diben, udoc = build(a.book, a.std)
    out = os.path.join(ROOT, 'standards', a.std)
    c = diben['counts']
    print(f"{a.std}: {c['chapters']} 章 / {c['units']} 单元 / {c['hanzi']:,} 汉字")

    if a.check:
        bad = 0
        for name, doc in (('底本.json', diben), ('units.json', udoc)):
            p = os.path.join(out, name)
            got = json.load(io.open(p, encoding='utf-8')) if os.path.isfile(p) else None
            if got != doc:
                print(f'✗ {name} 与重算不一致')
                bad += 1
        if bad:
            raise SystemExit(1)
        print('✅ 底本/单元层与重算一致')
        return

    os.makedirs(out, exist_ok=True)
    for name, doc in (('底本.json', diben), ('units.json', udoc)):
        with io.open(os.path.join(out, name), 'w', encoding='utf-8', newline='\n') as f:
            f.write(json.dumps(doc, ensure_ascii=False, indent=1) + '\n')
    print(f'→ standards/{a.std}/底本.json · units.json')


if __name__ == '__main__':
    main()
