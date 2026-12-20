#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""scripts/build_zhenduan_textbook_v5.py —— 中医诊断学教材（第五版底本）源正文层生成器

用途
    把 standards/zhenduan/底本.json（邓铁涛主编《中医诊断学》第五版扫描件）写成
    textbooks/01-zhongyi/05-zhongyi-zhen-duan-xue/ 下的源教材正文层：
        01-第1章-绪论.md … 06-第6章-附篇.md
    这是教材层的「源正文层」——节次取自扫描件书签，文字为 OCR 原文（形近字按原页校正过），
    未改写、未压缩、未抽样；改写层（N.3/N.5）另行撰写。

约定
    ##  节（N.M）
    ### 小节（N.M.K）
    #### 四级（N.M.K.J）
    书里不分小节的节（第1章 1.1/1.3/1.4）：正文直接写在 ## 之下。

用法
    python scripts/build_zhenduan_textbook_v5.py            # 写
    python scripts/build_zhenduan_textbook_v5.py --check    # 只比对，不写
"""
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'standards', 'zhenduan', '底本.json')
OUT = os.path.join(ROOT, 'textbooks', '01-zhongyi', '05-zhongyi-zhen-duan-xue')
HAND = os.path.join(ROOT, 'standards', 'zhenduan', 'textbook-hand.json')
HANZI = re.compile(r'[\u4e00-\u9fff]')


def hanzi(s):
    return len(HANZI.findall(s or ''))


def load():
    with io.open(SRC, encoding='utf-8') as f:
        return json.load(f)


def load_hand():
    """可选手写层：本项目的讲义（判定层），非底本原文，生成器按章追加在源正文之后。
    格式：{"chapters": {"5": {"section": "5.3 讲义：本章怎么讲", "markdown": "…"}}}"""
    if not os.path.exists(HAND):
        return {}
    with io.open(HAND, encoding='utf-8') as f:
        return json.load(f).get('chapters') or {}


def header_no(name):
    """01-第1章-绪论.md 用」
    输出文件名：两位章号 + 第N章 + 章题（去掉标点）。"""
    return name


def file_name(ch):
    title = re.sub(r'[\\/:*?"<>|、，。；：·\s]', '', ch['title'])
    return '%02d-第%s章-%s.md' % (int(ch['no']), ch['no'], title)


def para_block(paras, indent=''):
    out = []
    for p in paras or []:
        t = re.sub(r'[ \t]+', ' ', p or '').strip()
        if t:
            out.append(t)
    return out


# 章级插图：文件名与题注（图源在 textbooks/.../figures/，由 scripts/figures/render.js 渲染）
FIGURES = {
    '2': [('fig-01-四诊合参.svg', '图 1-1 四诊合参与辨证的关系')],
}


def render_chapter(ch, sha8, hand=None):
    L = []
    h = (hand or {}).get(str(ch['no']))
    L.append('# 第 %s 章 · %s' % (ch['no'], ch['title']))
    L.append('')
    L.append('> **源**：`standards/zhenduan/sources/中医诊断学（第五版）.pdf`（邓铁涛主编，214 页扫描件）'
             ' · 第 %s 章 · 源文 %s 字' % (ch['no'], format(ch['counts']['chars'], ',')))
    L.append('> **抽取**：`python scripts/build_zhenduan_scan_text.py` · sha256 `%s…` · 2026-12-12' % sha8)
    if h and h.get('markdown'):
        # 有讲义（本项目撰写层）的章：层次行如实写明判断层在哪，不再写「尚未撰写」
        L.append('> **层次**：本文件是**源教材正文层** —— 节次取自扫描件书签，文字为 OCR 原文'
                 '（反复认错的形近字已逐条回原页校正，未润色、未压缩、未抽样）。'
                 '判断层见本章末「%s」（本项目撰写层，非底本原文）；章契约见 `textbooks/README.md`。'
                 % (h.get('section') or ('%s.3 讲义：本章怎么讲' % ch['no'])))
    else:
        L.append('> **层次**：本文件是**源教材正文层** —— 节次取自扫描件书签，文字为 OCR 原文'
                 '（反复认错的形近字已逐条回原页校正，未润色、未压缩、未抽样）。'
                 '改写层（N.3「这个翻译丢掉了什么」/ N.5「争议与本项目立场」）尚未撰写，见 `textbooks/README.md` 章契约。')
    L.append('')
    L.append('---')
    L.append('')
    for sec in ch['secs']:
        L.append('## %s %s' % (sec['no'], sec['title']))
        L.append('')
        for p in para_block(sec.get('paras')):
            L.append(p)
            L.append('')
        for sub in sec['subs']:
            L.append('### %s %s' % (sub['no'], sub['title']))
            L.append('')
            for p in para_block(sub.get('paras')):
                L.append(p)
                L.append('')
            for it in sub.get('items') or []:
                L.append('#### %s %s' % (it['no'], it['title']))
                L.append('')
                for p in para_block(it.get('paras')):
                    L.append(p)
                    L.append('')
    for svg, cap in FIGURES.get(str(ch['no']), []):
        L.append('')
        L.append('![%s](figures/%s)' % (cap, svg))
        L.append('')
        L.append('> %s（源：`figures/%s.mmd`）' % (cap, svg[:-4]))
    h = (hand or {}).get(str(ch['no']))
    if h and h.get('markdown'):
        L.append('')
        L.append('## %s' % h.get('section', '%s.3 讲义：本章怎么讲' % ch['no']))
        L.append('')
        L.append(h['markdown'].strip())
        L.append('')
    while L and L[-1] == '':
        L.pop()
    return '\n'.join(L) + '\n'


def main():
    check = '--check' in sys.argv
    doc = load()
    hand = load_hand()
    sha8 = doc['source']['sha256'][:16]
    writes, same = 0, 0
    for ch in doc['chapters']:
        name = file_name(ch)
        path = os.path.join(OUT, name)
        text = render_chapter(ch, sha8, hand)
        if check:
            if not os.path.exists(path):
                print('MISSING', name)
                continue
            with io.open(path, encoding='utf-8') as f:
                if f.read() == text:
                    same += 1
                else:
                    print('DRIFT', name)
            continue
        with io.open(path, 'w', encoding='utf-8', newline='\n') as f:
            f.write(text)
        writes += 1
        print('写 %s（%s 字）' % (name, format(ch['counts']['chars'], ',')))
    print('%s：写 %d · 一致 %d' % ('check' if check else 'done', writes, same))


if __name__ == '__main__':
    main()
