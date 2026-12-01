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
  2. source.file 指向的文件必须存在（路径失效 → 红）
  3. counts.units 必须等于 units 数组长度（自洽 → 红）

没登记指纹的不报错，只计入「未登记」—— 那是待补清单，不是错误；但会让覆盖率一栏变小，
逼着补指纹而不是假装全覆盖。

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
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STD = os.path.join(ROOT, "standards")


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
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
            # 两种「找不到」要分开：
            #   库内路径（standards/…）失效 → 真错，红
            #   库外母本（裸文件名 qhzy-*.xlsx / 绝对路径 / 「派生：…」说明）→ CI 上必然没有，不算错
            # Windows 绝对路径（E:/textbooks/…）在 Linux runner 上不是 os.path.isabs，
            # 必须单独认出来，否则会被误判成「库内路径失效」
            win_abs = bool(__import__("re").match(r"^[A-Za-z]:[\/]", rel))
            if rel.startswith("standards/") or (os.sep in rel and not os.path.isabs(rel) and not win_abs):
                broken.append((name, rel))
            else:
                external.append((name, rel))
            continue
        checked += 1
        if sha256_of(abs_path) != sha:
            stale.append((name, rel))

    total = checked + len(nofp) + len(broken) + len(external)
    print(f"底本单元层 {total} 份：库内可校验 {checked} · 源在库外 {len(external)} · 未登记指纹 {len(nofp)} · 库内路径失效 {len(broken)}")
    print(f"自洽性（counts vs 条数）异常 {len(selfbad)}")

    for tag, rows, fmt in [
        ("✗ 源已变（units 未重出）", stale, lambda t: f"  · {t[0]} ← {t[1]}"),
        ("✗ 源文件路径失效", broken, lambda t: f"  · {t[0]} → {t[1]}"),
        ("✗ 自洽性问题", selfbad, lambda t: f"  · {t[0]}：{t[1]}"),
    ]:
        if rows:
            print(tag)
            for r in rows[:20]:
                print(fmt(r))
            if len(rows) > 20:
                print(f"  …另 {len(rows) - 20} 条")

    if external:
        print(f"（源在库外 {len(external)} 门，CI 无法校验：{('、'.join(sorted(n for n, _ in external)[:8]))}{'…' if len(external) > 8 else ''}）")
    if nofp:
        print(f"（未登记指纹 {len(nofp)} 门：{('、'.join(sorted(nofp)[:8]))}{'…' if len(nofp) > 8 else ''}）")

    fail = stale or broken or selfbad or (strict and nofp)
    if fail:
        print("\n✗ 底本单元层与源不一致")
        return 1
    print("✓ 底本单元层与源一致")
    return 0


if __name__ == "__main__":
    sys.exit(main())
