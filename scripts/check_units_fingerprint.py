# -*- coding: utf-8 -*-
"""scripts/check_units_fingerprint.py —— 底本单元层的「源指纹」校验（零外部依赖）

为什么需要这一支：units.json 由六七支不同的生成器产出（教材工作簿、经典原文、合成层…），
每支的 --check 各依赖自己的输入：opencc 的繁简转换、E:\\textbooks 里的母本 xlsx、
外源 JSON。这些依赖 CI 上都没有，于是底本层长期只有一部分受守。

同构的做法：**让产物自带源指纹**。每个 units.json 的 source 块里记着它从哪个文件生成、
那个文件当时的 sha256。校验只需要重算 sha256 再比对 —— 不读母本、不调 opencc、不重跑生成器，
跨环境完全可复现。

三条判据：
  1. 有指纹的：source.file 的当前 sha256 必须等于 source.sha256（源改了没重出 → 红）
  2. source.file 指向的库内文件必须存在（路径失效 → 红）
  3. counts.units 必须等于 units 数组长度（自洽 → 红）

没登记指纹的不报错，只计入「未登记」—— 那是待补清单，不是错误；但会让覆盖率一栏变小，
逼着补指纹而不是假装全覆盖。

行尾归一：指纹按 LF 归一后计算。Windows 本地写出的文件是 CRLF，git checkout 到 Linux 是 LF，
直接哈希原始 bytes 会让同一份内容在两边算出不同指纹 —— 这正是 CI 曾判「源已变」的根因。

用法：
  python scripts/check_units_fingerprint.py
  python scripts/check_units_fingerprint.py --strict   # 未登记指纹也算失败
"""
from __future__ import annotations

import glob
import hashlib
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STD = os.path.join(ROOT, "standards")
WIN_ABS = re.compile(r"^[A-Za-z]:[\\/]")


def sha256_of(path: str) -> str:
    """按 LF 归一化后取指纹（见模块说明的「行尾归一」）。"""
    with open(path, "rb") as f:
        data = f.read().replace(b"\r\n", b"\n")
    return hashlib.sha256(data).hexdigest()


def classify_missing(rel: str) -> str:
    """源文件找不到时分两类：库内路径失效（真错）与源在库外（CI 上正常）。

    「派生：无独立教材（母本 流行病学 / 生物化学）」这类说明文字也在 source.file 里，
    它含空格与斜杠，Linux 上会被当成相对路径 —— 用「有没有文件扩展名」先挡掉。
    """
    if rel.startswith("standards/"):
        return "broken"
    if WIN_ABS.match(rel):
        return "external"
    if not re.search(r"\.[A-Za-z0-9]{2,5}\s*$", rel):
        return "external"          # 说明文字，不是路径
    if os.sep in rel and not os.path.isabs(rel):
        return "broken"
    return "external"


def main() -> int:
    strict = "--strict" in sys.argv
    checked, nofp, broken, stale, selfbad, external = 0, [], [], [], [], []

    for p in sorted(glob.glob(os.path.join(STD, "*", "units.json"))):
        name = os.path.basename(os.path.dirname(p))
        if name.startswith("_"):
            continue
        try:
            d = json.load(io.open(p, encoding="utf-8"))
        except Exception as e:
            selfbad.append((name, f"JSON 解析失败：{e}"))
            continue

        units = d.get("units") or d.get("items") or []
        cnt = (d.get("counts") or {}).get("units")
        if cnt is not None and int(cnt) != len(units):
            selfbad.append((name, f"counts.units={cnt} 但实际 {len(units)} 条"))

        src = d.get("source") if isinstance(d.get("source"), dict) else {}
        rel, sha = src.get("file"), src.get("sha256")
        if not (rel and sha):
            nofp.append(name)
            continue

        abs_path = rel if os.path.isabs(rel) else os.path.join(ROOT, rel.replace("/", os.sep))
        if not os.path.exists(abs_path):
            (broken if classify_missing(rel) == "broken" else external).append((name, rel))
            continue

        checked += 1
        if sha256_of(abs_path) != sha:
            stale.append((name, rel))

    total = checked + len(nofp) + len(broken) + len(external)
    print(f"底本单元层 {total} 份：库内可校验 {checked} · 源在库外 {len(external)} · "
          f"未登记指纹 {len(nofp)} · 库内路径失效 {len(broken)}")
    print(f"自洽性（counts vs 条数）异常 {len(selfbad)}")

    for tag, rows in [
        ("✗ 源已变（units 未重出）", stale),
        ("✗ 源文件路径失效", broken),
        ("✗ 自洽性问题", selfbad),
    ]:
        if rows:
            print(tag)
            for n, x in rows[:20]:
                print(f"  · {n} → {x}")
            if len(rows) > 20:
                print(f"  …另 {len(rows) - 20} 条")

    if external:
        names = "、".join(sorted(n for n, _ in external)[:8])
        print(f"（源在库外 {len(external)} 门，CI 无法校验：{names}{'…' if len(external) > 8 else ''}）")
    if nofp:
        names = "、".join(sorted(nofp)[:8])
        print(f"（未登记指纹 {len(nofp)} 门：{names}{'…' if len(nofp) > 8 else ''}）")

    if stale or broken or selfbad or (strict and nofp):
        print("\n✗ 底本单元层与源不一致")
        return 1
    print("✓ 底本单元层与源一致")
    return 0


if __name__ == "__main__":
    sys.exit(main())
