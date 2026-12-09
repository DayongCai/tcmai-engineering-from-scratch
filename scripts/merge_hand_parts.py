#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scripts/merge_hand_parts.py —— 把 standards/<std>/hand-parts/*.json 并回 textbook-hand.json

判断层由多名撰写者分片写（p1/p2/…），每片只含它负责的章。此脚本把各片并回母文件，
保留母文件里未被覆盖的章与 note；字段只认 n2/n5/n4/n6/questions。

用法：
  python scripts/merge_hand_parts.py --std zhongyi-zhineng-shebei --dry
  python scripts/merge_hand_parts.py --std zhongyi-zhineng-shebei

为什么不让子代理直接写母文件：两片并发写同一文件必然互相覆盖；分片 + 合并能把
「谁写了哪章」留在磁盘上，出事可回溯到具体片。
"""
import argparse
import glob
import io
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIELDS = ('n2', 'n5', 'n4', 'n6')


def hz(s):
    return len([c for c in str(s or '') if '\u4e00' <= c <= '\u9fa5'])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--std', required=True)
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()

    base = os.path.join(ROOT, 'standards', a.std, 'textbook-hand.json')
    if not os.path.exists(base):
        sys.exit('无 textbook-hand.json: ' + base)
    d = json.load(io.open(base, encoding='utf-8'))
    ch = d['chapters']
    parts = sorted(glob.glob(os.path.join(ROOT, 'standards', a.std, 'hand-parts', '*.json')))
    if not parts:
        sys.exit('无 hand-parts/*.json')

    before = {f: sum(hz(v.get(f)) for v in ch.values()) for f in FIELDS}
    touched = []
    for p in parts:
        j = json.load(io.open(p, encoding='utf-8'))
        for k, v in j.items():
            if k not in ch:
                sys.exit('!! %s 里有未知章号 %s' % (os.path.basename(p), k))
            for f in FIELDS:
                if v.get(f):
                    ch[k][f] = v[f]
            if v.get('questions'):
                ch[k]['questions'] = v['questions']
            touched.append(k)
    dup = sorted({k for k in touched if touched.count(k) > 1})
    after = {f: sum(hz(v.get(f)) for v in ch.values()) for f in FIELDS}

    print('%s · 片 %d 个 · 覆盖 %d 章%s' % (a.std, len(parts), len(set(touched)),
                                        (' · 重复章 %s' % dup) if dup else ''))
    for f in FIELDS:
        print('  %s: %d → %d (%+d)' % (f, before[f], after[f], after[f] - before[f]))
    if a.dry:
        print('(dry-run，未写盘)')
        return
    io.open(base, 'w', encoding='utf-8', newline='\n').write(
        json.dumps(d, ensure_ascii=False, indent=2) + '\n')
    print('written', base)


if __name__ == '__main__':
    main()
