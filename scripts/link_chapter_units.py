# -*- coding: utf-8 -*-
"""scripts/link_chapter_units.py —— 在章节正文里按「节」标出底本单元 locator

为什么需要：本仓章节大多写「**教材出处:** 教材·第 3 章（3.1 阴阳辨证 …）」——
给到了「章 + 节名」，但底本单元在**小节**一级（3.1.1）。读者拿着 3.1 回不到任何一格，
审计的单元级覆盖率也因此是 0。

做法：按底本的 sec（节）把该节的单元 locator 汇总，写到正文对应 ## 小节的标题下，
格式 `> 底本：教材·第3章·3.1.1、3.1.2`。只插入引用行，不改标题、不改段落结构
（章节结构断言盯的是小节数/加粗/实质段，插一行 blockquote 不影响）。

用法：
  python scripts/link_chapter_units.py --slug 11-zhongyi-waike-xue --chapter 03-bianzheng
  python scripts/link_chapter_units.py --slug 11-zhongyi-waike-xue --all
  python scripts/link_chapter_units.py --slug ... --all --check   # 只报告将插入几处
"""
from __future__ import annotations

import argparse
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STD = os.path.join(ROOT, "standards")
MARK = "> 底本："


def find_units_dir(slug):
    bare = re.sub(r"^\d{2}-", "", slug)
    alias_p = os.path.join(STD, "subject-alias.json")
    alias = {}
    if os.path.exists(alias_p):
        alias = (json.load(io.open(alias_p, encoding="utf-8")).get("subjects") or {})
    cands = [slug, bare]
    rec = alias.get(slug)
    if isinstance(rec, dict):
        cands.append(rec.get("units"))
    for c in cands:
        if c and os.path.exists(os.path.join(STD, c, "units.json")):
            return c
    return None


def sec_map(units_dir):
    """{章号: {节号: [单元 locator, ...]}}"""
    U = json.load(io.open(os.path.join(STD, units_dir, "units.json"), encoding="utf-8"))
    out = {}
    for u in U.get("units") or U.get("items") or []:
        lc = u.get("locator") or ""
        m = re.match(r"教材·第\s*(\d+)\s*章·([\d.]+)", lc)
        if not m:
            continue
        ch, sub = m.group(1), m.group(2)
        sec = ".".join(sub.split(".")[:2])          # 3.1.1 → 3.1
        out.setdefault(ch, {}).setdefault(sec, []).append(sub)
    for ch in out:
        for sec in out[ch]:
            out[ch][sec].sort(key=lambda x: [int(p) for p in x.split(".") if p.isdigit()])
    return out


def process(slug, chapter, check):
    units_dir = find_units_dir(slug)
    if not units_dir:
        print(f"✗ {slug} 没有可解析的 units.json", file=sys.stderr)
        return 1
    smap = sec_map(units_dir)

    base = None
    for d in os.listdir(os.path.join(ROOT, "departments")):
        p = os.path.join(ROOT, "departments", d, slug)
        if os.path.isdir(p):
            base = p
            break
    if not base:
        print(f"✗ 找不到课程目录 {slug}", file=sys.stderr)
        return 1

    C = json.load(io.open(os.path.join(base, "chapters.json"), encoding="utf-8"))
    targets = C.get("chapters") or []
    if chapter:
        targets = [c for c in targets if c.get("slug") == chapter]
        if not targets:
            print(f"✗ 没有章节 {chapter}", file=sys.stderr)
            return 1

    inserted, touched = 0, 0
    for c in targets:
        n = int(c.get("n") or 0)
        path = os.path.join(base, "chapters", c["slug"], "docs", "zh.md")
        if not os.path.exists(path):
            continue
        lines = io.open(path, encoding="utf-8").read().split("\n")
        # 已有标记就跳过（幂等）
        if any(l.startswith(MARK) for l in lines):
            continue
        secs = smap.get(str(n)) or {}
        if not secs:
            continue
        # 每个 ## 小节，按顺序对应该章的第 i 节
        out, i = [], 0
        for line in lines:
            out.append(line)
            if line.startswith("## "):
                i += 1
                key = f"{n}.{i}"
                subs = secs.get(key)
                if subs:
                    locs = "、".join(subs)
                    out.append("")
                    out.append(f"{MARK}教材·第{n}章·{locs}")
                    inserted += 1
        if inserted and not check:
            io.open(path, "w", encoding="utf-8", newline="\n").write("\n".join(out))
        touched += 1
    tag = "将插入" if check else "已插入"
    print(f"{'✓' if inserted else '·'} {slug}{'/' + chapter if chapter else ''}："
          f"{tag} {inserted} 处底本引用 · 覆盖 {touched} 章")
    return 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--chapter", default=None)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    if not a.all and not a.chapter:
        print("✗ 需要 --chapter 或 --all", file=sys.stderr)
        return 1
    return process(a.slug, a.chapter, a.check)


if __name__ == "__main__":
    sys.exit(main())
