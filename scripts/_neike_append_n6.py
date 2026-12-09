#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给「本库撰写层」综合章追加 N.6 讲义段（这类章无生成器、无 REWRITE 块，正文即出处）。
用法： python scripts/_neike_append_n6.py --frag scratch/n6_neike.txt [--check]
片段用 @@CH:<n>@@ 分隔；按章号定位 textbooks/01-zhongyi/10-zhongyi-neike-xue/NN-第N章-*.md，
把 N.6 段插到「> **免责声明**」行之前（即 N.5 之后）；幂等：已存在同号 N.6 则整段替换。
"""
import argparse, glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TB = os.path.join(ROOT, "textbooks", "01-zhongyi", "10-zhongyi-neike-xue")
N6_START = "## N.6 讲义：本章怎么讲"


def parse_frag(text):
    parts = re.split(r"(?m)^@@CH:(\d+)@@[ \t]*$", text)
    out = {}
    for i in range(1, len(parts), 2):
        out[int(parts[i])] = parts[i + 1].strip("\n")
    if not out:
        raise SystemExit("✗ 片段里没有任何 @@CH:n@@ 标记")
    return out


def chapter_file(n):
    hits = sorted(glob.glob(os.path.join(TB, f"{n:02d}-第{n}章-*.md")))
    if len(hits) != 1:
        raise SystemExit(f"✗ 第 {n} 章文件匹配 {len(hits)} 个：{hits}")
    return hits[0]


def build_section(body):
    # body 已含 "### N.6.1 …" 子节；这里补一级标题
    return f"{N6_START}\n\n{body.strip()}\n\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--frag", required=True)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    with open(a.frag, encoding="utf-8") as f:
        frags = parse_frag(f.read())

    rc = 0
    for n, body in sorted(frags.items()):
        path = chapter_file(n)
        disk = open(path, encoding="utf-8").read()
        section = build_section(body)

        # 去掉旧 N.6（若有）到免责声明/本章小结之前的整段，便于幂等重算
        pat = re.compile(r"## N\.6 讲义：本章怎么讲\n.*?(?=\n(?:> \*\*免责声明\*\*|## 本章小结))", re.S)
        # 插到「> **免责声明**」或「## 本章小结」之前
        m = re.search(r"(?m)^> \*\*免责声明\*\*", disk) or re.search(r"(?m)^## 本章小结", disk)
        if not m:
            print(f"✗ 第 {n} 章找不到插入锚点（免责声明/本章小结）")
            rc = 1
            continue
        idx = m.start()
        head = disk[:idx]
        # 先剥掉旧的 N.6 段（从它的标题起到锚点前）
        i6 = head.find(N6_START)
        if i6 >= 0:
            head = head[:i6]
        base = head.rstrip("\n") + "\n\n"
        new = base + section + disk[idx:]

        if a.check:
            if new != disk:
                print(f"✗ 第 {n} 章 N.6 与片段不一致（重跑注入）")
                rc = 1
            else:
                print(f"✓ 第 {n} 章 N.6 一致")
            continue
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(new)
        print(f"✓ 第 {n} 章已注入 N.6：{os.path.basename(path)}")
    return rc


if __name__ == "__main__":
    sys.exit(main())
