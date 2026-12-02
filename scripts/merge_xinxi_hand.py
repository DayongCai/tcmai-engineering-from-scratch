# -*- coding: utf-8 -*-
"""把 standards/zhongyi-xinxi-xue/hand-parts/*.json 并回 textbook-hand.json（保留原 note 与未覆盖章）。"""
import json, io, os, glob, sys

ROOT = 'E:/tcmai-engineering-from-scratch'
SLUG = 'zhongyi-xinxi-xue'
base = os.path.join(ROOT, 'standards', SLUG, 'textbook-hand.json')
d = json.load(io.open(base, encoding='utf-8'))
ch = d['chapters']
parts = sorted(glob.glob(os.path.join(ROOT, 'standards', SLUG, 'hand-parts', '*.json')))
if not parts:
    print('no parts'); sys.exit(1)
added = 0
for p in parts:
    j = json.load(io.open(p, encoding='utf-8'))
    for k, v in j.items():
        if k not in ch:
            print('!! 未知章号', k, p); sys.exit(2)
        for f in ('n2', 'n5', 'n4'):
            if v.get(f):
                ch[k][f] = v[f]
        if v.get('questions'):
            ch[k]['questions'] = v['questions']
        added += 1
hz = lambda s: len([c for c in str(s or '') if '\u4e00' <= c <= '\u9fa5'])
tot = {f: sum(hz(v.get(f)) for v in ch.values()) for f in ('n2', 'n5', 'n4')}
print('合并', added, '章 · n2', tot['n2'], '· n5', tot['n5'], '· n4', tot['n4'])
io.open(base, 'w', encoding='utf-8', newline='\n').write(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
print('written', base)
