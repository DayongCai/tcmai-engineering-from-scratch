#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scripts/refresh_buzhang_stats.py —— 按磁盘实测刷新 standards/<slug>/补章登记.json 的 stats

为什么需要：补章登记的 `stats.hanzi/citations/quotes` 是「这一章多大」的登记，正文一改就过期；
过期数字比没有更糟——看板和缺口清单会拿它当事实。本脚本只重算这三个数，正文与登记条目一律不动。

口径（2026-11-16 首次登记时即如此，已用 HEAD 版本验证可复现：1818/6/1）：
  hanzi     = [\\u4e00-\\u9fa5] 计数
  citations = 「外源·<来源> 第N条」出现次数（含第N–M条）
  quotes    = 行首 `> 「` 的引文块数

用法：
  python scripts/refresh_buzhang_stats.py zhongyao-du-li jiankang-pinggu ...   # 写
  python scripts/refresh_buzhang_stats.py --check zhongyao-du-li               # 只报差异
"""
from __future__ import annotations

import glob
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CIT = re.compile(r'外源·[^第\n|）]{1,60}第[0-9]+(?:\.[0-9]+)*(?:[–-][0-9]+(?:\.[0-9]+)*)?条')
QUO = re.compile(r'^>\s*「', re.M)
HAN = re.compile(r'[\u4e00-\u9fa5]')


def counts(path: str, hanzi_only: bool = False) -> dict:
    s = io.open(path, encoding='utf-8').read()
    out = {'hanzi': len(HAN.findall(s))}
    if not hanzi_only:
        out['citations'] = len(CIT.findall(s))
        out['quotes'] = len(QUO.findall(s))
    return out


def main() -> int:
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    check = '--check' in sys.argv
    hanzi_only = '--hanzi-only' in sys.argv
    if not args:
        print(__doc__)
        return 2
    rc = 0
    for slug in args:
        p = os.path.join(ROOT, 'standards', slug, '补章登记.json')
        if not os.path.exists(p):
            print(f'✗ 缺 {p}')
            rc = 3
            continue
        d = json.load(io.open(p, encoding='utf-8'))
        changed = 0
        for ch in d.get('chapters') or []:
            f = os.path.join(ROOT, ch.get('file') or '')
            if not ch.get('file') or not os.path.exists(f):
                print(f'!! {slug} 第 {ch.get("no")} 章文件不存在，跳过')
                continue
            new = counts(f, hanzi_only=hanzi_only)
            old = ch.get('stats') or {}
            merged = dict(old)
            merged.update(new)
            if old != merged:
                changed += 1
                if check:
                    print(f'  ~ {slug} 第 {ch.get("no")} 章 {old} → {merged}')
                ch['stats'] = merged
        if changed and not check:
            io.open(p, 'w', encoding='utf-8', newline='\n').write(
                json.dumps(d, ensure_ascii=False, indent=2) + '\n')
        print(f'{"·" if check else "✓"} {slug}: {changed} 章 stats 有变化 / 共 {len(d.get("chapters") or [])} 章')
        if check and changed:
            rc = 1
    return rc


if __name__ == '__main__':
    sys.exit(main())
