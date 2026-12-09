#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""报告每章：正文(去块) CJK + n6片段 CJK + 预估合计，对标 8300。用法：
  python scripts/_n6_report.py --subject 05-zhongyi-zhen-duan-xue --frag scratch/x.txt
"""
import argparse, glob, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HAN = re.compile(r"[\u4e00-\u9fff]")
BLOCK = re.compile(r"\n?<!-- REWRITE:BEGIN -->[\s\S]*?<!-- REWRITE:END -->\n?", re.M)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--subject", required=True)
    ap.add_argument("--frag", required=True)
    a = ap.parse_args()
    frag = open(a.frag, encoding="utf-8").read()
    parts = re.split(r"(?m)^@@CH:(\d+)@@[ \t]*$", frag)
    n6 = {}
    for i in range(1, len(parts), 2):
        n6[int(parts[i])] = len(HAN.findall(parts[i + 1]))
    d = os.path.join(ROOT, "textbooks", a.subject.split("/")[0], a.subject.split("/")[1]) \
        if "/" in a.subject else os.path.join(ROOT, "textbooks", "01-zhongyi", a.subject)
    tot = 0
    print(f"{'ch':>3} {'body':>6} {'n6':>6} {'proj':>6} {'need':>6}")
    for f in sorted(glob.glob(os.path.join(d, "[0-9]*.md"))):
        m = re.match(r"\d+-第(\d+)章-", os.path.basename(f))
        if not m:
            continue
        n = int(m.group(1))
        if n not in n6:
            continue
        t = open(f, encoding="utf-8").read()
        cur = len(HAN.findall(t))
        proj = cur + n6[n]
        need = 8300 - proj
        tot += 1
        flag = "OK" if need <= 0 else f"+{need}"
        print(f"{n:>3} {cur:>6} {n6[n]:>6} {proj:>6} {flag:>6}")
    print(f"共 {tot} 章")


if __name__ == "__main__":
    main()
