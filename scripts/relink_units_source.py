# -*- coding: utf-8 -*-
"""scripts/relink_units_source.py —— 把 units.json 的源指纹重新指向库内 底本.json

背景：一批 units.json 是早期脚本（已不在库）产出的，source.file 写的是库外母本文件名
（`qhzy-中医儿科学.xlsx`）或「派生：无独立教材」这类说明。CI 上没有 E:\\textbooks，
这些指纹永久无法校验 —— 78 门就这样落在守卫之外。

做法：只要同目录有 底本.json，就把 source 改成指向它（库内路径），sha256 取该文件的当前值
（按 LF 归一后计算，见 check_units_fingerprint.py 的说明），原来源信息保留在 dibenSource
里作溯证。改造只动 source 块，units/counts 一个字节不碰。

为什么不重跑生成器：这些课的生成器（如 scratch/mk_units_from_docs.py）已不在库，
重跑等于重新切一遍单元 —— 那是换数据，不是补指纹。

用法：
  python scripts/relink_units_source.py --check     # 只报告需要迁移的
  python scripts/relink_units_source.py             # 执行迁移
  python scripts/relink_units_source.py --refresh   # 已指向库内但指纹过时的，重算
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
    """按 LF 归一化后取指纹（与 check_units_fingerprint.py 同一口径）。"""
    with open(path, "rb") as f:
        data = f.read().replace(b"\r\n", b"\n")
    return hashlib.sha256(data).hexdigest()


def needs(rel, sha) -> bool:
    """True = 该条需要处理（无指纹，或源在库外）。"""
    if rel and sha:
        ap = rel if os.path.isabs(rel) else os.path.join(ROOT, rel.replace("/", os.sep))
        if os.path.exists(ap):
            return False              # 已指向可读文件
        if rel.startswith("standards/"):
            return False              # 库内路径失效，交给 fingerprint 门去报
        return True                   # 源在库外（裸文件名 / Windows 绝对路径 / 说明文字）
    return True                       # 无指纹


def main() -> int:
    check = "--check" in sys.argv
    refresh = "--refresh" in sys.argv
    todo, skip = [], []

    for p in sorted(glob.glob(os.path.join(STD, "*", "units.json"))):
        name = os.path.basename(os.path.dirname(p))
        if name.startswith("_"):
            continue
        d = json.load(io.open(p, encoding="utf-8"))
        src = d.get("source") if isinstance(d.get("source"), dict) else {}
        diben = os.path.join(STD, name, "底本.json")

        if not needs(src.get("file"), src.get("sha256")):
            if refresh and os.path.exists(diben) and src.get("sha256") != sha256_of(diben):
                todo.append((name, p, src, diben, "refresh"))
            continue
        if not os.path.exists(diben):
            skip.append(name)
            continue
        todo.append((name, p, src, diben, "relink"))

    print(f"待处理 {len(todo)} 门（relink {sum(1 for t in todo if t[4] == 'relink')} · "
          f"refresh {sum(1 for t in todo if t[4] == 'refresh')}）· 无 底本.json 跳过 {len(skip)} 门")
    if check:
        for name, _, src, _, kind in todo[:12]:
            print(f"  · [{kind}] {name}：{src.get('file') or '(无指纹)'}")
        if len(todo) > 12:
            print(f"  …另 {len(todo) - 12} 门")
        return 1 if todo else 0

    for name, p, src, diben, kind in todo:
        d = json.load(io.open(p, encoding="utf-8"))
        old = d.get("source") if isinstance(d.get("source"), dict) else {}
        new = dict(old)
        new["file"] = f"standards/{name}/底本.json"
        new["sha256"] = sha256_of(diben)
        new.setdefault("label", "底本")
        if old.get("file") and old.get("file") != new["file"]:
            new["dibenSource"] = dict(old.get("dibenSource") or {},
                                      originFile=old["file"],
                                      originSha256=old.get("sha256"))
        d["source"] = new
        io.open(p, "w", encoding="utf-8", newline="\n").write(
            json.dumps(d, ensure_ascii=False, indent=1) + "\n")
    print(f"✓ 处理 {len(todo)} 门 · 跳过 {len(skip)} 门（无 底本.json）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
