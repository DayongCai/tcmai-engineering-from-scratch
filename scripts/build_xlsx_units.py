# -*- coding: utf-8 -*-
"""scripts/build_xlsx_units.py —— 教材母本 xlsx → 底本层（底本.json + units.json + 底本.md）

为什么单独一支：已有的 build_textbook_units.py 只服务 jichu/zhenduan/fangji/yaoli 四门，
硬编码课程名、硬编码三种底本形态。给它加课等于往里塞 if；而「从 xlsx 切底本」这件事
对 40+ 门课是同一个动作，值得一个按目录参数化的通用脚本。

工作簿形态（qhzy-*.xlsx，见 E:\\textbooks）：
  每个正文 sheet 一章，5 列：章 | 节 | 小节 | 段 | 内容
  章标题行   章=1 节空 小节空 段空
  节标题行   节=1.1
  小节标题行 小节=1.1.1
  条目标题行 段=1  内容形如「1.1.1.1 标题」
  正文行     段=11 内容为正文（段值首位＝条目序号，后续位＝该条目第几行）
  元数据 sheet 以「0」开头，或属于平台说明类（不在「NN 标题」形态）

切分口径：**一小节一单元**（与 erke/yiguwen/jichu 一致），locator 写「教材·第N章·1.1.1」，
可逐字回查 xlsx。

用法：
  python scripts/build_xlsx_units.py --xlsx "E:/textbooks/qhzy-医古文.xlsx" --slug 02-yi-gu-wen
  python scripts/build_xlsx_units.py --xlsx ... --slug ... --check   # 只比对不写
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import sys

try:
    import openpyxl
except ImportError:
    print("✗ 需要 openpyxl", file=sys.stderr)
    sys.exit(1)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STD = os.path.join(ROOT, "standards")
HANZI = re.compile(r"[\u4e00-\u9fff]")
DIGITS = re.compile(r"\d")
VALUE_RE = re.compile(
    r"\d+(?:\.\d+)?\s*(?:mg/kg|mg|μg|ug|ng|g|kg|ml|mL|L|%|℃|°C|mmol/L|mol/L|U/L|Hz|"
    r"小时|分钟|秒|天|日|周|月|年|岁|次|倍|度|分|厘米|毫米|毫升|千克|克|升|毫克|微克)"
)
CH_TITLE = re.compile(r"^第\s*([0-9一二三四五六七八九十百]+)\s*章\s*(.*)$")
ITEM_NO = re.compile(r"^(\d+(?:\.\d+)+)\s+(.*)$")
# 平台说明类 sheet：不是正文，跳过
META_NAMES = {"0封面", "0映射1", "0映射2", "0映射3", "0改写说明", "0分布式体系", "0历史", "0目录",
              "平台建设与依赖", "ICD11统一命名", "多智能体协同", "兼容性思维流", "可复用Skills",
              "平台支撑完整性", "平台度量", "120门教材互适矩阵", "医古文知识单元库"}


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def cell(row, i):
    v = row[i] if i < len(row) else None
    t = ("" if v is None else str(v)).strip()
    # 部分工作簿（如伤寒论讲义）用「00」占位空层级
    return "" if t in ("00", "0") and i > 0 else t


def parse_workbook(path):
    wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    chapters = []
    for sn in wb.sheetnames:
        # 元数据 sheet：以「0」开头且紧跟非数字（0封面 / 0映射1 / 0目录），
        # 不能用 startswith('0') —— 那会把「01 医古文概论」这类正文章一起误杀
        if sn in META_NAMES or re.match(r"^0[^\d]", sn):
            continue
        m = re.match(r"^(\d{1,2})\s+(.+)$", sn)
        if m:
            ch_no, ch_title = str(int(m.group(1))), m.group(2).strip()
        else:
            # 卷制工作簿：「卷第一」「附章AI时代」也算一章，编号取顺序
            mv = re.match(r"^(卷第?[一二三四五六七八九十百零\d]+|附章)(.*)$", sn)
            if not mv:
                continue
            ch_no, ch_title = str(len(chapters) + 1), f"{mv.group(1)}{mv.group(2)}".strip()
        ws = wb[sn]
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            continue
        # 表头：章|节|小节|段|内容
        start = 1 if rows and str(rows[0][0] or "").strip() == "章" else 0
        ch = {"no": ch_no, "title": ch_title, "sheet": sn, "secs": []}
        cur_sec = cur_sub = None
        for row in rows[start:]:
            no_ch, no_sec, no_sub, no_par, text = (cell(row, i) for i in range(5))
            if not text:
                continue
            mt = CH_TITLE.match(text)
            if mt and not no_sec and not no_sub and not no_par:
                ch["title"] = mt.group(2).strip() or ch["title"]
                continue
            # 卷制工作簿把「篇」写成正文行：【篇】辨脉法第一
            if text.startswith("【篇】") and not no_sec and not no_sub:
                cur_sec = {"no": str(len(ch["secs"]) + 1), "title": text[3:].strip(), "subs": []}
                ch["secs"].append(cur_sec)
                cur_sub = None
                continue
            if no_sec and not no_sub and not no_par:
                cur_sec = {"no": no_sec, "title": text, "subs": []}
                ch["secs"].append(cur_sec)
                cur_sub = None
                continue
            if no_sub and not no_par:
                if cur_sec is None:
                    cur_sec = {"no": "", "title": "", "subs": []}
                    ch["secs"].append(cur_sec)
                cur_sub = {"no": no_sub, "title": text, "paras": [], "items": []}
                cur_sec["subs"].append(cur_sub)
                continue
            # 卷制工作簿没有「小节」列：正文行直接挂在节下，这里合成一个小节
            if no_par and cur_sub is None and cur_sec is not None:
                seq = len(cur_sec["subs"]) + 1
                sub_no = f"{cur_sec['no'] or ch['no']}.{seq}"
                cur_sub = {"no": sub_no, "title": cur_sec["title"] or text[:20], "paras": [], "items": []}
                cur_sec["subs"].append(cur_sub)
            if no_par:
                if cur_sub is None:
                    if cur_sec is None:
                        cur_sec = {"no": "", "title": "", "subs": []}
                        ch["secs"].append(cur_sec)
                    cur_sub = {"no": "", "title": "", "paras": [], "items": []}
                    cur_sec["subs"].append(cur_sub)
                mi = ITEM_NO.match(text)
                if mi:
                    cur_sub["items"].append({"no": mi.group(1), "title": mi.group(2).strip(), "paras": []})
                else:
                    digits = re.sub(r"\D", "", no_par)
                    idx = int(digits[0]) - 1 if digits else 0
                    if 0 <= idx < len(cur_sub["items"]):
                        cur_sub["items"][idx]["paras"].append(text)
                    else:
                        cur_sub["paras"].append(text)
                continue
            # 无编号、非标题：小节级正文
            if cur_sub is not None:
                cur_sub["paras"].append(text)
        if ch["secs"]:
            chapters.append(ch)
    wb.close()
    return chapters


def counts_of(chapters):
    secs = sum(len(c["secs"]) for c in chapters)
    units = sum(len(s["subs"]) for c in chapters for s in c["secs"])
    body = []
    for c in chapters:
        for s in c["secs"]:
            for u in s["subs"]:
                body.append(u["title"])
                body += u["paras"]
                for it in u["items"]:
                    body.append(it["title"])
                    body += it["paras"]
    txt = "\n".join(body)
    return {
        "chapters": len(chapters),
        "secs": secs,
        "units": units,
        "hanzi": len(HANZI.findall(txt)),
        "digits": len(DIGITS.findall(txt)),
        "valueLike": len(VALUE_RE.findall(txt)),
    }


def unit_body(sub):
    parts = []
    for p in sub["paras"]:
        parts.append(p)
    for it in sub["items"]:
        parts.append(it["title"])
        parts += it["paras"]
    return "\n".join(x for x in parts if x)


def units_from_diben(diben):
    """从底本.json 重算 units（不读 xlsx）—— CI 上没有母本工作簿时靠它校验。"""
    units = []
    for c in diben["chapters"]:
        for si, s in enumerate(c["secs"], 1):
            for ui, u in enumerate(s["subs"], 1):
                body = unit_body(u)
                # locator 必须唯一且可回查：卷制工作簿的小节列是空的，用「节序号.小节序号」补齐
                sub_no = u["no"] or f"{s['no'] or si}.{ui}"
                units.append({
                    "chapter": c["no"],
                    "chapterTitle": f"第{c['no']}章 {c['title']}",
                    "sec": s["title"],
                    "sub": sub_no,
                    "title": u["title"],
                    "locator": f"教材·第{c['no']}章·{sub_no}",
                    "body": body,
                    "hanzi": len(HANZI.findall(body)),
                })
    return units


def build(xlsx, slug, book=None):
    chapters = parse_workbook(xlsx)
    if not chapters:
        raise SystemExit(f"✗ 没解析出任何章：{xlsx}")
    book = book or os.path.basename(xlsx)[5:-5]
    diben = {
        "book": book,
        "edition": "岐黄智医版种子内容 · 分布式体系适配版（qhzy 工作簿）",
        "author": "见工作簿「0封面」署名",
        "note": "教材母本为 Excel 工作簿，非古籍；引文标「教材·第N章·N.M.K」",
        "numbering": "章-节-小节-段 四级编号沿用工作簿（第N章 / N.M / N.M.K / N.M.K.J）；引用写「教材·第N章·N.M.K」",
        "source": {"path": os.path.abspath(xlsx), "bytes": os.path.getsize(xlsx),
                   "sha256": sha256(xlsx), "sheets": len(chapters)},
        "chapters": chapters,
        "counts": counts_of(chapters),
        "method": "scripts/build_xlsx_units.py（5 列工作簿 → 章/节/小节/条目，逐字不改写）",
    }
    return diben


def render_md(diben):
    out = [f"# {diben['book']} · 底本", ""]
    out.append(f"> {diben['edition']}")
    out.append(f"> 来源：`{diben['source']['path']}`（{diben['source']['bytes']} B · sha256 {diben['source']['sha256'][:16]}…）")
    out.append("")
    for c in diben["chapters"]:
        out.append(f"## 第{c['no']}章 {c['title']}")
        out.append("")
        for s in c["secs"]:
            out.append(f"### {s['no']} {s['title']}")
            out.append("")
            for u in s["subs"]:
                out.append(f"#### {u['no']} {u['title']}")
                out.append("")
                for p in u["paras"]:
                    out.append(p)
                    out.append("")
                for it in u["items"]:
                    out.append(f"**{it['no']} {it['title']}**")
                    out.append("")
                    for p in it["paras"]:
                        out.append(p)
                        out.append("")
    return "\n".join(out).rstrip() + "\n"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--xlsx", default=None, help="母本工作簿；省略时按已落盘的 底本.json 校验")
    ap.add_argument("--slug", default=None, help="单个学科；与 --all 二选一")
    ap.add_argument("--all", action="store_true", help="按 data/xlsx-units.json 逐门处理")
    ap.add_argument("--book", default=None)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()

    if a.all:
        man = json.load(io.open(os.path.join(ROOT, "data", "xlsx-units.json"), encoding="utf-8"))
        bad = 0
        for slug, xlsx in (man.get("subjects") or {}).items():
            path = os.path.join(r"E:\textbooks", xlsx) if os.name == "nt" else ""
            rc = run_one(a, slug, path if os.path.exists(path) else None)
            bad += 1 if rc is False else 0
        print(f"{'✗' if bad else '✓'} {len(man['subjects'])} 门 · 失败 {bad}")
        sys.exit(1 if bad else 0)

    rc = run_one(a, a.slug, a.xlsx)
    sys.exit(0 if rc else 1)


def run_one(a, slug, xlsx):
    d = os.path.join(STD, slug)
    diben_path = os.path.join(d, "底本.json")
    units_path = os.path.join(d, "units.json")

    if xlsx and os.path.exists(xlsx):
        diben = build(xlsx, slug, a.book)
    elif os.path.exists(diben_path):
        # CI 上没有 E:\textbooks：以已提交的 底本.json 为源，校验 units.json 是否与它一致
        diben = json.load(io.open(diben_path, encoding="utf-8"))
        print(f"{slug}：未提供母本工作簿，按 standards/{slug}/底本.json 校验")
    else:
        print(f"✗ 既没有 --xlsx，也没有 standards/{slug}/底本.json", file=sys.stderr)
        return False

    units = units_from_diben(diben)
    diben_text = json.dumps(diben, ensure_ascii=False, indent=1) + "\n"
    uj = {
        "source": {"file": f"standards/{slug}/底本.json",
                   "sha256": hashlib.sha256(diben_text.encode()).hexdigest(),
                   "dibenSource": diben.get("source"),
                   "script": "scripts/build_xlsx_units.py"},
        "basis": "教材工作簿四级编号（章/节/小节/段），一小节一单元",
        "counts": dict(diben["counts"], units=len(units)),
        "chapters": [{"no": c["no"], "title": f"第{c['no']}章 {c['title']}"} for c in diben["chapters"]],
        "units": units,
    }
    c = diben["counts"]
    print(f"{slug}：章 {c['chapters']} · 节 {c['secs']} · 单元 {len(units)} · 汉字 {c['hanzi']}")

    os.makedirs(d, exist_ok=True)
    targets = {diben_path: diben_text, os.path.join(d, "底本.md"): render_md(diben),
               units_path: json.dumps(uj, ensure_ascii=False, indent=1) + "\n"}
    drift = []
    for p, txt in targets.items():
        if a.check:
            if not os.path.exists(p) or io.open(p, encoding="utf-8").read() != txt:
                drift.append(os.path.relpath(p, ROOT).replace("\\", "/"))
        else:
            io.open(p, "w", encoding="utf-8", newline="\n").write(txt)
    if a.check:
        if drift:
            print("✗ 漂移：%s" % "、".join(drift), file=sys.stderr)
            return False
        print("✓ 底本层与源一致")
        return True
    print(f"✓ 写入 standards/{slug}/：底本.json · 底本.md · units.json")
    return True


if __name__ == "__main__":
    main()
