#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把多个 @@CH:n@@ 片段按章号拼接（后者接在前者之后）。用法：
  python scripts/_merge_frag.py OUT.txt IN1.txt IN2.txt [...]
同名章号正文以空行连接、顺序保持。用于「先写骨架、再补厚」的迭代。
"""
import re, sys

def parse(text):
    parts = re.split(r"(?m)^@@CH:(\d+)@@[ \t]*$", text)
    out = []
    for i in range(1, len(parts), 2):
        out.append((int(parts[i]), parts[i + 1]))
    return out

def main():
    if len(sys.argv) < 3:
        raise SystemExit("用法: _merge_frag.py OUT IN1 [IN2 ...]")
    out_path = sys.argv[1]
    order, acc = [], {}
    for p in sys.argv[2:]:
        with open(p, encoding="utf-8") as f:
            for n, body in parse(f.read()):
                body = body.strip("\n")
                if n not in acc:
                    order.append(n); acc[n] = [body]
                else:
                    acc[n].append(body)
    chunks = []
    for n in order:
        chunks.append(f"@@CH:{n}@@\n" + "\n\n".join(acc[n]) + "\n")
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(chunks))
    print(f"✓ 合并 {len(order)} 章 → {out_path}")

if __name__ == "__main__":
    main()
