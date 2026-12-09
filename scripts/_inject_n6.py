#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 @@CH:<n>@@ 分隔的 N.6 讲义片段写进 standards/<slug>/rewrite-plan.json 各章的 n6 字段。
用法： python scripts/_inject_n6.py --slug zhenduan --frag scratch/n6_zhenduan.txt [--check]
只改 plan 的 n6，不动正文；随后由 scripts/apply_rewrite_block.py 重算 REWRITE 块。
"""
import argparse, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def parse_frag(text):
    parts = re.split(r"(?m)^@@CH:(\d+)@@[ \t]*$", text)
    out = {}
    # parts[0] 是首个标记前的内容；之后成对 (num, body)
    for i in range(1, len(parts), 2):
        n = int(parts[i])
        body = parts[i + 1].strip("\n")
        if not body.strip():
            raise SystemExit(f"✗ 第 {n} 章片段为空")
        out[n] = body
    if not out:
        raise SystemExit("✗ 片段里没有任何 @@CH:n@@ 标记")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", required=True)
    ap.add_argument("--frag", required=True)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()

    plan_path = os.path.join(ROOT, "standards", a.slug, "rewrite-plan.json")
    with open(plan_path, encoding="utf-8") as f:
        plan = json.load(f)
    with open(a.frag, encoding="utf-8") as f:
        frags = parse_frag(f.read())

    for ch in plan["chapters"]:
        if ch["n"] in frags:
            ch["n6"] = frags[ch["n"]]
    missing = sorted(set(frags) - {c["n"] for c in plan["chapters"]})
    if missing:
        print(f"✗ 片段章号不在 plan 里：{missing}")
        return 1

    text = json.dumps(plan, ensure_ascii=False, indent=2) + "\n"
    if a.check:
        old = open(plan_path, encoding="utf-8").read()
        if old != text:
            print(f"✗ {a.slug} rewrite-plan.json 与片段不一致（重跑注入）")
            return 1
        print(f"✓ {a.slug} rewrite-plan.json 与片段一致（{len(frags)} 章）")
        return 0
    with open(plan_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print(f"✓ {a.slug} 写入 n6：{sorted(frags)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
