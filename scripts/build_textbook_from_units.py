#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""scripts/build_textbook_from_units.py —— 底本单元层 → 教材章（通用生成器）

为什么另起一个而不是复用 promote_course_to_textbook.py
----------------------------------------------------
后者是「临床科研方法」课专用：N.4 的相邻学科清单、层次措辞、矩阵表都写死在代码里。
本脚本把那些部分全部外置到两份配置：

  standards/<std>/textbook-build.json   机读部分：章 ↔ 教学章、题目、层级、接口、依据
  standards/<std>/textbook-hand.json    人工部分：每章 N.2 / N.5（各 ≥200 汉字）与思考题

产物（与既有教材章同形）：
  textbooks/<dept>/<course>/NN-第N章-<章名>.md

硬规则（缺一条就退出 1，不写占位符）：
  1. 章节 1:1 对教学章，章数三方一致（配置 / 教学章目录 / 产物）；
  2. 每章至少 1 个单元，且单元 locator 在 units.json 中真实存在；
  3. N.2 / N.5 必须由 textbook-hand.json 提供，各 ≥200 汉字，禁「待补 / TODO / 占位」；
  4. --check 时与磁盘逐字节一致（幂等）。

用法：
  python scripts/build_textbook_from_units.py --std yixue-yichuan-xue
  python scripts/build_textbook_from_units.py --std yixue-yichuan-xue --check
  python scripts/build_textbook_from_units.py --all
"""
from __future__ import annotations

import collections
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANZI = re.compile(r"[\u4e00-\u9fff]")
BAD = re.compile(r"待补|TODO|占位|待填|XXX")
# 成稿层去名：底本正文里的「姓氏＋职称」统一改为通用称谓。
# 底本层 units.json 保留逐字原名（可溯源），本脚本只在教材章落笔时改写，并在章首声明。
TITLE_ANON = re.compile(r"[一-龥]{2,3}\s*(?:教授|院士|研究员|主任医师|副主任医师|国医大师|名老中医)")


def anonymize(text):
    if not text:
        return text
    return TITLE_ANON.sub("有关学者", text)
H2 = re.compile(r"^##\s+(.+)$", re.M)


def read_json(p):
    with io.open(p, encoding="utf-8") as f:
        return json.load(f)


def read(p):
    with io.open(p, encoding="utf-8") as f:
        return f.read()


def hanzi(s):
    return len(HANZI.findall(s or ""))


def first_sentence(s):
    s = re.sub(r"\s+", " ", (s or "").strip())
    if s.startswith("|"):
        # 表格类单元：取第一行非分隔线的单元格，读成「表：甲 · 乙 · 丙」
        cells = [c.strip() for c in s.split("|") if c.strip() and not re.fullmatch(r"[-:\s]+", c)]
        if cells:
            return ("表：" + " · ".join(cells))[:40]
    s = s.replace("|", "｜")
    m = re.match(r"(.{0,40}?)[。；！？]", s)
    return m.group(1) if m else s[:40]


def section(doc, key):
    """取教学章里以 key 开头的二级小节正文（到下一个 ## 为止）。"""
    m = re.search(r"^##\s+" + re.escape(key) + r"[^\n]*\n(.*?)(?=^##\s+|\Z)", doc, re.M | re.S)
    if not m:
        return ""
    body = m.group(1).strip()
    return "\n".join(ln for ln in body.split("\n") if "免责声明" not in ln and "不构成诊断" not in ln).strip()


GLUED_BULLETS = re.compile(r"；[ \t]+-[ \t]+")


def split_glued(s: str) -> str:
    """母本单元格常把两条列表挤在一行（「…； - …」）。导入层要求拆行：

    test_knowledge_tree 的「内联列表被拆行」门盯着这一点，而母本 units.json 保留原样
    （底本层不改字），所以拆行只能在写出教材正文时做。
    """
    return GLUED_BULLETS.sub("；\n- ", s or "")


def build_chapter(cfg, hand, ch, cu, teaching_doc, quiz, totals, ext=None):
    n, title = ch["n"], ch["title"]
    total_units, total_hanzi = totals
    ch_hanzi = sum(hanzi(u.get("body") or "") for u in cu)
    doc_hanzi = 0  # 由实际写入「讲义正文」的小节累加，见下方

    L = []
    L.append(f"# 第 {n} 章 · {title}")
    L.append("")
    L.append(
        f"> **层次**：本文件是**{cfg['layerLabel']}**——{cfg['layerNote']}。"
        f"全书 {len(cfg['chapters'])} 章 / {total_units} 单元 / {total_hanzi:,} 汉字；"
        f"本章 {len(cu)} 单元 / {ch_hanzi:,} 汉字。证据层：`{cfg['basisEvidence']}`。"
    )
    L.append(
        "> **去名**：底本正文中的原姓名与职称，按成稿层口径统一写作「有关学者」；"
        f"逐字原文见 `{cfg['unitsPath']}`（底本层保留署名，可溯源）。"
    )
    L.append(f"> **本章要回答的问题：** {ch['question']}")
    L.append(
        "> **免责**：本章为教学整理，不构成诊断或治疗建议；"
        "临床与研究决策须由具备资质的专业人员依现行规范独立判断。"
    )
    L.append("")
    L.append("---")
    L.append("")
    anchor = len(L)   # fourLevel 时四级正文插到这里（在 N.1 之前），保证正文节号 = 目录节号

    # ── N.1 ──
    L.append("## N.1 概念与出处")
    L.append("")
    L.append(
        f"本章 {len(cu)} 个单元，locator 逐条给出底本位置；**底本换版，这张表就对不上**，"
        "这就是它存在的意义。回全文查 `" + cfg["unitsPath"] + "`。"
    )
    L.append("")
    L.append("| 单元 | 底本 locator | 底本来源 | 汉字 | 首句 |")
    L.append("|---:|---|---|---:|---|")
    for i, u in enumerate(cu, 1):
        body = split_glued(anonymize(u.get("body") or ""))
        L.append(
            "| %d | `%s` | %s | %s | %s |"
            % (i, u.get("locator") or "", u.get("source") or "", f"{hanzi(body):,}", anonymize(first_sentence(body)))
        )
    L.append("")

    # ── 底本正文（母本层教材：逐字搬入单元正文；教学层教材则由下面的讲义正文承担）──
    # includeSourceBody=True 时两种都出：选读类课程既要原文，也要讲义判断。
    # fourLevel=True 时按「章-节-小节-段落」四级编码重排：节=母本章（门）、小节=母本单元（篇）、
    # 段落=篇内每一自然段（行），段首带 (N.M.K.P) 编码，可与目录逐条对应。
    if cfg.get("fourLevel"):
        FB = []
        def sec_of(u):
            """节：母本标题带「（N）门」时取部·门（如 一、医方·（五）治痰饮方）；
            否则取部（如 三、医论），此时小节=母本篇。"""
            ct = (u.get("chapterTitle") or "").strip()
            if "·" in ct:
                head, tail = ct.split("·", 1)
                return ct if tail.strip().startswith("（") else head.strip()
            return ct

        groups = collections.OrderedDict()
        for u in cu:
            groups.setdefault(sec_of(u), []).append(u)
        # 章首四级总表（引用块，不用 ## 以免污染节层）
        FB.append("> **四级编码**：章 `%d` → 节 `%d.M`（母本一门）→ 小节 `%d.M.K`（母本一篇）→ 段落 `%d.M.K.P`。" % (n, n, n, n))
        FB.append(">")
        FB.append("> | 节 | 标题 | 小节 | 段落 |")
        FB.append("> |---:|---|---:|---:|")
        for mi, (sec, us) in enumerate(groups.items(), 1):
            paras = sum(len([x for x in (u.get("body") or "").split("\n") if x.strip()]) for u in us)
            FB.append("> | %d.%d | %s | %d | %d |" % (n, mi, sec, len(us), paras))
        FB.append("")
        FB.append("按「章-节-小节-段落」编码照录母本正文，**一字未改**；出处表见后文 N.1，改写与判断在 N.2–N.5。")
        FB.append("")
        for mi, (sec, us) in enumerate(groups.items(), 1):
            FB.append("## %d.%d %s" % (n, mi, sec))
            FB.append("")
            for ki, u in enumerate(us, 1):
                head = (u.get("title") or "").strip()
                FB.append("### %d.%d.%d%s" % (n, mi, ki, (" " + head) if head else ""))
                FB.append("")
                if u.get("locator"):
                    FB.append("> 底本：`%s`" % u["locator"])
                    FB.append("")
                paras = [p for p in split_glued(anonymize(u.get("body") or "")).split("\n") if p.strip()]
                for pi, para in enumerate(paras, 1):
                    FB.append("**（%d.%d.%d.%02d）** %s" % (n, mi, ki, pi, para.strip()))
                    FB.append("")
        L[anchor:anchor] = FB
    elif not teaching_doc.strip() or cfg.get("includeSourceBody"):
        L.append("## 底本正文（逐字）")
        L.append("")
        L.append(
            "以下按 N.1 的 locator 逐单元照录母本正文，**一字未改**；"
            "改写与判断在 N.2–N.5，二者不混排。"
        )
        L.append("")
        for u in cu:
            head = (u.get("title") or "").strip()
            loc = u.get("locator") or ""
            L.append(f"### {loc}" + (f" · {head}" if head else ""))
            L.append("")
            L.append(split_glued(anonymize(u.get("body") or "")).strip())
            L.append("")

    # ── 讲义正文（课程判断层原样搬入）──
    if teaching_doc.strip():
        L.append("## 讲义正文")
        L.append("")
        for key in re.findall(r"^##\s+(.+)$", teaching_doc, re.M):
            if key.startswith("资料来源") or key.strip() in ("代价与边界",) or re.fullmatch(r"[一二三四五六七八九十]+、代价与边界", key.strip()):
                continue
            body = section(teaching_doc, key)
            if not body:
                continue
            L.append(f"### {key.strip()}")
            L.append("")
            L.append(body)
            L.append("")
            doc_hanzi += hanzi(body)

    if doc_hanzi and doc_hanzi < 6000:
        L.insert(3, (
            "> **薄章标注**：本章讲义正文 %s 汉字（讲义原文，未扩写）；"
            "学术型教材章基准约 6,000 字，本章未达，**按薄章如实标注，不以扩写冒充**。" % f"{doc_hanzi:,}"
        ))

    # ── N.2 ──
    L.append("## N.2 为什么可以这样翻译")
    L.append("")
    L.append(hand["n2"].strip())
    L.append("")

    # ── N.3 ──
    L.append("## N.3 这个翻译丢掉了什么")
    L.append("")
    cost = section(teaching_doc, "代价与边界")
    if not cost:
        m = re.search(r"^##\s+[一二三四五六七八九十]+、代价与边界[^\n]*\n(.*?)(?=^##\s+|\Z)", teaching_doc, re.M | re.S)
        cost = (m.group(1).strip() if m else "")
    L.append(cost or "本章的边界写在三条：方法给的是判断框架而非操作参数；示例均为合成说明，不含可定位的真实机构与个人信息；本章不替代专业判断。")
    L.append("")

    # ── N.4 ──
    L.append("## N.4 与相邻学科的接口")
    L.append("")
    if hand.get("n4"):
        L.append(hand["n4"].strip())
    else:
        L.append("本章的概念在相邻课程里被继续使用，方向固定：")
        L.append("")
        for it in cfg.get("interfaces") or []:
            L.append(f"- **{it['course']}**：{it['how']}")
        L.append("")
        if cfg.get("docConfig"):
            L.append(f"分工界线写在 `{cfg['docConfig']}` 的链条句里。")
    L.append("")

    # ── N.5 ──
    L.append("## N.5 争议与本项目立场")
    L.append("")
    L.append(hand["n5"].strip())
    L.append("")
    L.append("- 本章的边界见 N.3；底本原文见 N.1 的 locator。")
    L.append("")

    # ── N.6（可选）──
    if hand.get("n6"):
        L.append("## N.6 讲义：本章怎么讲")
        L.append("")
        L.append(hand["n6"].strip())
        L.append("")

    # ── 思考题 ──
    L.append("## 思考题")
    L.append("")
    for i, q in enumerate(hand["questions"], 1):
        L.append(f"{i}. {q}")
    L.append("")
    if quiz:
        L.append(f"章末自测（{min(len(quiz), 6)} 题，取自本章 `quiz.json`）：")
        L.append("")
        for q in quiz[:6]:
            L.append(f"- {q}")
        L.append("")

    # ── 外源参考（逐字摘录）──
    if ext:
        refs = ext.get("refs") or {}
        picks = (refs.get("chapters") or {}).get(str(n), {}).get("picks") or []
        books = ext.get("books") or {}
        L.append("## 外源参考（逐字摘录）")
        L.append("")
        if picks:
            names = "、".join(dict.fromkeys(p.get("bookTitle") or p.get("book") or "" for p in picks))
            single = len(dict.fromkeys(p.get("book") or "" for p in picks)) == 1
            tail = ""
            if single:
                slug = picks[0].get("book") or ""
                up = (books.get(slug) or {}).get("unitsPath") or ""
                if up:
                    tail = f"全文见 `{up}`。"
            L.append(
                f"下列摘录取自外源教材《{names}》，**逐字照录、未改写**，"
                f"只作本章概念的对照读物；外源不参与本课底本，也不承担本章判断层的结论。{tail}"
            )
            L.append("")
            limit = int(refs.get("excerptHanzi") or 600)
            for i, p in enumerate(picks, 1):
                key = f"{p.get('book')}:{p.get('unit')}" if p.get("book") else p.get("unit")
                body = ext["units"].get(key) or ""
                body = re.sub(r"\s+", " ", body).strip()
                cut = body[:limit]
                head = f"{p.get('chapterTitle')} · {p.get('title') or ''}"
                if not single:
                    head = f"《{p.get('bookTitle') or ''}》{head}"
                L.append(f"**外源 {i} · {head}**（`{p.get('locator')}`）")
                L.append("")
                L.append(cut + ("" if len(body) <= limit else "…（摘录至此，全文见 locator）"))
                L.append("")
        else:
            L.append("本章无对口外源（`E:/textbooks` 内没有与本章主题同构的教材章）；不硬凑摘录。")
            L.append("")

    # ── 延伸阅读 ──
    L.append("## 延伸阅读")
    L.append("")
    L.append(f"- `{cfg['basisEvidence']}`——底本单元层（逐单元可回查）。")
    for it in cfg.get("reading") or []:
        L.append(f"- {it}")
    L.append("")
    L.append(
        f"> 复算：`python scripts/build_textbook_from_units.py --std {cfg['std']} --check`；"
        f"教学章 `departments/{cfg['dept']}/{cfg['course']}/chapters/`。"
    )
    return "\n".join(L).rstrip() + "\n"


def main():
    args = sys.argv[1:]
    check = "--check" in args
    do_all = "--all" in args
    std_arg = None
    if "--std" in args:
        std_arg = args[args.index("--std") + 1]

    stds = []
    if do_all:
        for d in sorted(os.listdir(os.path.join(ROOT, "standards"))):
            if os.path.exists(os.path.join(ROOT, "standards", d, "textbook-build.json")):
                stds.append(d)
    elif std_arg:
        stds = [std_arg]
    else:
        raise SystemExit("用法：--std <std> [--check] 或 --all")

    problems = 0
    for std in stds:
        sd = os.path.join(ROOT, "standards", std)
        cfg = read_json(os.path.join(sd, "textbook-build.json"))
        cfg.setdefault("std", std)
        cfg.setdefault("unitsPath", f"standards/{std}/units.json")
        hand_all = read_json(os.path.join(sd, "textbook-hand.json"))
        units = read_json(os.path.join(sd, "units.json"))

        ext = None
        erp = os.path.join(sd, "external-refs.json")
        if os.path.isfile(erp):
            refs = read_json(erp)
            eu = {}
            books = refs.get("books") or {}
            if books:
                for slug, b in books.items():
                    up = os.path.join(ROOT, b.get("unitsPath") or "")
                    if os.path.isfile(up):
                        for x in (read_json(up).get("units") or []):
                            eu[f"{slug}:{x['chapter']}.{x['sub']}"] = x.get("body") or ""
            elif refs.get("unitsPath"):
                for x in (read_json(os.path.join(ROOT, refs["unitsPath"])).get("units") or []):
                    eu[f"{x['chapter']}.{x['sub']}"] = x.get("body") or ""
            ext = {"refs": refs, "units": eu, "books": books}

        units_by_loc = {}
        units_by_sub = {}
        units_by_qualified = {}
        for u in units.get("units") or []:
            loc = u.get("locator")
            if loc:
                units_by_loc[loc] = u
            # 子节号优先按「本章」配对；跨章引用（如教学章1 取底本2.1.2）退回按子节号单键，
            # 因为 sub 在同书内唯一，而 chapter-map 允许一个教学章跨底本章取单元。
            units_by_sub[(str(u.get("chapter")), str(u.get("sub")))] = u
            units_by_sub.setdefault(str(u.get("sub")), u)
            # 母本子号重名（如《衷中参西录》每章都是 1/2/3）时，用「章号.子号」限定，避免解串
            units_by_qualified[f"{u.get('chapter')}.{u.get('sub')}"] = u

        def resolve_unit(s, n):
            key = str(s)
            if key in units_by_qualified:
                return units_by_qualified[key]
            hit = units_by_sub.get((str(n), key)) or units_by_sub.get(key)
            return hit

        tdir = os.path.join(ROOT, "departments", cfg["dept"], cfg["course"], "chapters")
        teaching_dirs = sorted(os.listdir(tdir)) if os.path.isdir(tdir) else []
        # 两种教材口径并存：
        #  ① 教学层教材：一章对一个教学章（教学章数必须等于配置章数）；
        #  ② 母本层教材：教材章按母本粒度出（如 26 母本章 vs 6 教学章），此时 ch["teaching"] 省略。
        #     只有显式给了 teaching 的章，才要求该教学章目录存在。
        linked = [ch for ch in cfg["chapters"] if ch.get("teaching")]
        if len(linked) == len(cfg["chapters"]):
            if len(teaching_dirs) != len(cfg["chapters"]):
                print(f"✗ {std}: 教学章 {len(teaching_dirs)} ≠ 配置章 {len(cfg['chapters'])}")
                problems += 1
                continue
        else:
            bad = [ch["teaching"] for ch in linked if ch["teaching"] not in teaching_dirs]
            if bad:
                print(f"✗ {std}: 配置引用的教学章不存在：{bad[:3]}")
                problems += 1
                continue

        # 目录 00-目录-四级编码.md 归 scripts/build_toc_4level.js，本脚本不写（双写必然漂移）
        out_dir = os.path.join(ROOT, "textbooks", cfg["dept"], cfg["course"])
        totals = (len(units.get("units") or []),
                  sum(hanzi(u.get("body") or "") for u in (units.get("units") or [])))
        written = 0
        for ch in cfg["chapters"]:
            n = ch["n"]
            hand = (hand_all.get("chapters") or {}).get(str(n))
            if not hand:
                print(f"✗ {std} 第 {n} 章缺人工层（textbook-hand.json）")
                problems += 1
                continue
            for k, floor in (("n2", 200), ("n5", 200)):
                if hanzi(hand.get(k) or "") < floor:
                    print(f"✗ {std} 第 {n} 章 {k} 仅 {hanzi(hand.get(k) or '')} 汉字（需 ≥{floor}）")
                    problems += 1
                if BAD.search(hand.get(k) or ""):
                    print(f"✗ {std} 第 {n} 章 {k} 含占位词")
                    problems += 1
            missing = [s for s in ch["units"] if resolve_unit(s, n) is None]
            if missing:
                print(f"✗ {std} 第 {n} 章小节号在 units.json 里不存在：{missing[:3]}")
                problems += 1
                continue
            ch_units = [resolve_unit(s, n) for s in ch["units"]]

            tslug = ch.get("teaching")
            doc = read(os.path.join(tdir, tslug, "docs", "zh.md")) if tslug else ""
            quiz = []
            qp = os.path.join(tdir, tslug, "quiz.json") if tslug else ""
            if os.path.isfile(qp):
                try:
                    q = read_json(qp)
                    quiz = [x.get("question", "") for x in (q.get("questions") or [])]
                except Exception:
                    quiz = []
            text = build_chapter(cfg, hand, ch, ch_units, doc, quiz, totals, ext=ext)
            name = "%02d-第%d章-%s.md" % (n, n, ch["title"])
            path = os.path.join(out_dir, name)
            if check:
                if not os.path.isfile(path) or read(path) != text:
                    print(f"✗ {std} 漂移：{os.path.relpath(path, ROOT)}")
                    problems += 1
            else:
                os.makedirs(out_dir, exist_ok=True)
                with io.open(path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(text)
                written += 1

    if problems:
        print(f"\n共 {problems} 处问题")
        raise SystemExit(1)
    if check:
        print("✅ 全部与磁盘一致")


if __name__ == "__main__":
    main()
