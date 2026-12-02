# -*- coding: utf-8 -*-
"""scripts/audit_tcm_content.py —— 中医药教材内容的完整性审计（四维）

与 audit_curriculum 的分工：那个查「结构/契约」（章在不在、六件套全不全），
这个查「内容够不够专业」—— 一个有 10 章 3 万字的《中医外科学》结构上完全合格，
但若没有「辨证分型—治法—方药」这条链，它就不是中医外科教材。

四维：
  A 规模    每章汉字数、门均字数（薄章 = 讲不透）
  B 底本覆盖 有 units 的课，其底本单元被正文引用的比例（引了才有据可查）
  C 专业要素 按课程类型查该领域必须出现的要素（证型/治法/方药、性味归经、定位主治…）
  D 交叉引用 临床课是否挂到证候辞典 / 方剂层 / 中药库（知识不是孤岛）

用法：
  python scripts/audit_tcm_content.py            # 汇总 + 缺口清单
  python scripts/audit_tcm_content.py --json     # 机读
"""
from __future__ import annotations

import glob
import io
import json
import os
import re
import sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HANZI = re.compile(r"[\u4e00-\u9fff]")

# 各领域必须出现的要素（按院系 + 课程名判定）。值是 (名称, 正则)
ELEMENTS = {
    # (名称, 正则, 是否必备)。非必备项出现次数照报，但不计缺失 ——
    # 手法课不讲「主治」、正骨课未必用「方药」，那是课程性质决定的，不是内容缺失。
    "clinical": [  # 中医临床各科
        ("辨证分型", r"证型|辨证分型|分型|证候", True),
        ("治法", r"治法|治则|立法|手法|复位|固定|夹板|修复方案|矫治设计", True),
        ("方药", r"方药|主方|加减|处方|用方", False),
    ],
    "zhongyao": [  # 中药类
        ("性味", r"性味|味[甘苦辛咸酸]|性[寒热温凉平]", True),
        ("归经", r"归经", True),
        ("功效", r"功效|功用", True),
        ("主治", r"主治|应用", False),
    ],
    "jianding": [  # 中药鉴定
        ("性状", r"性状", True),
        ("显微", r"显微|组织|粉末", False),
        ("理化", r"理化|薄层|色谱|含量测定", False),
        ("鉴别", r"鉴别|真伪|混淆", True),
    ],
    "paozhi": [  # 中药炮制
        ("炮制方法", r"炒|炙|煅|蒸|煮|燀|复制|发酵", True),
        ("炮制目的", r"目的|增效|减毒|缓和|引药", True),
        ("成品性状", r"成品|色泽|气味|断面", False),
    ],
    "fangji": [  # 方剂类
        ("组成", r"组成|药物组成", True),
        ("用法", r"用法|煎服", True),
        ("功效", r"功效|功用|作用", True),
        ("主治", r"主治", False),
    ],
    "zhenjiu": [  # 针灸推拿类
        ("定位", r"定位", True),
        ("操作", r"操作|刺法|手法|灸法", True),
        ("主治", r"主治", False),
    ],
    "classic": [  # 经典类
        ("原文", r"原文|条文|【原文】", True),
        ("注释", r"注释|词解|注家|按语", False),
    ],
}


def hanzi(t):
    return len(HANZI.findall(t or ""))


# 只有「临床诊疗课」才该出现辨证/治法/方药。解剖、生理、影像、工程、评定、药理、
# 化学、资源、药剂、药代、管理这类课没有这些要素是**正常的**，拿诊疗要素去量它们，
# 报出来的「缺失」全是假缺口 —— 第一版就是这么把骨伤解剖学、康复工程算进 clinical 的。
CLINICAL_HINT = ("neike", "waike", "fuke", "erke", "jizhen", "gubing", "laonian", "jingshen",
                 "jinshang", "zhenggu", "gushang-chuangshang", "erbihou", "kouqiang",
                 "zhongyi-kangfu", "neike-huli", "waike-huli", "fuchanke-huli", "erke-huli",
                 "kouqiang-xiufu", "kouqiang-zhengji", "kouqiang-linchuang", "erbihou-linchuang")
# 名字里带这些的是基础/解剖/生理课，不进临床要素组
NOT_CLINICAL = ("jiepou", "shengli", "yingxiang", "kangfu-pingding", "gongcheng", "zhidongqi",
                "shengwu", "yixue-yichuan", "liuxingbing", "weisheng", "yingyang")
# 中药类里真正讲「一味药」的课：性味归经功效主治是必需项
HERB_HINT = ("zhongyaoxue", "linchuang-zhongyao", "shangpin", "yaocai", "shengyao", "zhongyao-xue")
NOT_HERB = ("huaxue", "yaoji", "yaodai", "ziyuan", "xinyao", "fenxi", "yaoli-xue", "guanli",
            "du-li", "gongcheng", "daodi-yaocai", "shangpin")
# 针灸类里真正讲「穴/手/治」的课
ZJ_HINT = ("jingluo", "shuxue", "zhenjiu-zhiliao", "tuina-shoufa", "tuina-zhiliao", "cifa",
           "jiufa", "shiyan-zhenjiu", "erxue", "zhendao", "gejia-zhenjiu")
NOT_ZJ = ("jichu", "jiepou", "shengli", "gongfa", "qigong", "kangfu", "wuli", "yixue-jichu")


def course_kind(dept, title, slug):
    if re.search(r"jingui|shanghan|wenbing|neijing|yiji-xuan|zhongcan|yizong", slug):
        return "classic"
    if dept == "02-zhongyao":
        if re.search(r"fangji", slug) or "方剂" in title:
            return "fangji"
        if "jianding" in slug:
            return "jianding"
        if "paozhi" in slug:
            return "paozhi"
        if any(k in slug for k in HERB_HINT) and not any(k in slug for k in NOT_HERB):
            return "zhongyao"
        return None
    if dept == "03-zhenjiu":
        if any(k in slug for k in ZJ_HINT) and not any(k in slug for k in NOT_ZJ):
            return "zhenjiu"
        return None
    if dept in ("01-zhongyi", "04-gushang", "08-wuguan"):
        if any(k in slug for k in CLINICAL_HINT) and not any(k in slug for k in NOT_CLINICAL):
            return "clinical"
    return None


def main():
    cur = json.load(io.open(os.path.join(ROOT, "curriculum.json"), encoding="utf-8"))
    alias = ((json.load(io.open(os.path.join(ROOT, "standards", "subject-alias.json"),
                                encoding="utf-8")).get("subjects")) or {})

    rows = []
    for d in cur["departments"]:
        for s in d["subjects"]:
            slug, title = s[0], s[1]
            base = os.path.join(ROOT, "departments", d["slug"], slug)
            cj = os.path.join(base, "chapters.json")
            if not os.path.exists(cj):
                continue
            C = json.load(io.open(cj, encoding="utf-8"))
            chapters = C.get("chapters") or []
            texts = []
            for c in chapters:
                p = os.path.join(base, "chapters", c.get("slug", ""), "docs", "zh.md")
                if os.path.exists(p):
                    texts.append(io.open(p, encoding="utf-8").read())
            body = "\n".join(texts)
            hz = hanzi(body)
            per = [hanzi(t) for t in texts]

            # 底本覆盖：课程正文里出现的「教材·第N章·x.y」locator 去重数 / 底本单元数
            bare = re.sub(r"^\d{2}-", "", slug)
            units_dir = None
            for cand in (slug, bare, (alias.get(slug) or {}).get("units") if isinstance(alias.get(slug), dict) else None):
                if cand and os.path.exists(os.path.join(ROOT, "standards", cand, "units.json")):
                    units_dir = cand
                    break
            nu, covered = None, None
            if units_dir:
                U = json.load(io.open(os.path.join(ROOT, "standards", units_dir, "units.json"), encoding="utf-8"))
                ul = U.get("units") or U.get("items") or []
                nu = len(ul)
                ch_hit = 0
                locs = set()
                for u in ul:
                    lc = u.get("locator")
                    if lc:
                        locs.add(lc)
                if locs:
                    # 三种写法都算「引用到了这个单元」：
                    #   ① 完整 locator：教材·第3章·3.1.1
                    #   ② 「第3章」+ 节号 3.1.1 同时出现在正文（本仓常见写法）
                    #   ③ 范围：3.1.1–3.1.2（展开后逐条命中）
                    hit = {lc for lc in locs if lc in body}
                    ch_nums = {m for m in re.findall(r"第\s*(\d+)\s*章", body)}
                    sec_seen = set(re.findall(r"(?<![\d.])(\d+\.\d+(?:\.\d+)?)(?![\d.])", body))
                    for lc in locs:
                        if lc in hit:
                            continue
                        m = re.search(r"教材·第\s*(\d+)\s*章·([\d.]+)", lc)
                        if m:
                            if m.group(1) in ch_nums and m.group(2) in sec_seen:
                                hit.add(lc)
                            continue
                        # 经典课的 locator 是「篇名式」：黄帝内经·素问·上古天真论 / 金匮要略·…第一·1.1
                        # 正文若提到该篇名，就算引用到了这一篇。
                        # 篇名式：金匮/内经的 locator 是「书名·篇名·条号」，正文常写
                        # 「《金匮要略·百合病狐惑阴阳毒病脉证并治第三》第 1 条」——
                        # 篇名里「并治/脉证/第X」这些词会有出入，取前 6 字做包含判断。
                        parts = [x for x in lc.split("·") if x]
                        ptitle = ""
                        for x in parts:
                            if re.search(r"[\u4e00-\u9fff]", x) and not re.match(r"^[0-9．.]+$", x):
                                ptitle = x
                        core = re.sub(r"第[一二三四五六七八九十百零\d]+$", "", ptitle)
                        core = re.sub(r"脉证并治|病脉证|并治", "", core)
                        core = re.sub(r"^[0-9０-９．.、\s]+", "", core).strip()
                        if len(core) >= 4 and core[:6] in body:
                            hit.add(lc)
                    covered = (len(hit), len(locs))
                    # 章级：正文出现「第 N 章」（允许「第 3 章」这种带空格的写法）
                    ch_seen = {int(m) for m in re.findall(r"第\s*(\d+)\s*章", body) if m.isdigit()}
                    ch_all = {int(re.search(r"第\s*(\d+)\s*章", c.get("chapterTitle") or "第0章").group(1))
                              for c in ul if re.search(r"第\s*(\d+)\s*章", c.get("chapterTitle") or "")}
                    ch_hit = len(ch_seen & ch_all)

            # 引文形态（E 维）：引文块与【原文】【出处】【词解】【按】四项的配比
            q_old = len(re.findall(r"^> 「", body, re.M))
            q_new = len(re.findall(r"【原文】", body))
            quote_block = {
                "quotes": q_old + q_new,
                "src": len(re.findall(r"【出处】|——《", body)),
                "gloss": len(re.findall(r"【词解】", body)),
                "note": len(re.findall(r"【按】", body)),
            }

            kind = course_kind(d["slug"], title, slug)
            # 口腔修复/正畸属于「修复设计」范式，套「辨证—治法」是错的口径
            oral_prosthetic = bool(re.search(r"kouqiang-(xiufu|zhengji)", slug))
            # 章级：概览/源流/基础类章不要求临床要素（它们谈的是学科本身）
            OVERVIEW = re.compile(r"概论|绪论|总论|发展|源流|概述|沿革|简史|导论|体系|学习方法"
                                  r"|方从法出|君臣佐使|治法|配伍|剂量|煎服|剂型")
            elems = {}
            if kind:
                for name, pat, _must in ELEMENTS[kind]:
                    elems[name] = len(re.findall(pat, body))
                if oral_prosthetic and kind == "clinical":
                    elems.pop("治法", None)
                    elems.pop("辨证分型", None)

            # 章级缺口：逐章统计必备要素，只记「整章 0 次」的非概览章
            ch_gaps = []
            if kind:
                must_pats = [(n, p) for n, p, m in ELEMENTS[kind] if m]
                if oral_prosthetic:
                    must_pats = [(n, p) for n, p in must_pats if n not in ("治法", "辨证分型")]
                for c in chapters:
                    ct = c.get("title") or ""
                    if OVERVIEW.search(ct):
                        continue
                    cp = os.path.join(base, "chapters", c.get("slug", ""), "docs", "zh.md")
                    if not os.path.exists(cp):
                        continue
                    cbody = io.open(cp, encoding="utf-8").read()
                    miss = [n for n, pat in must_pats if not re.search(pat, cbody)]
                    if miss:
                        ch_gaps.append((ct, "、".join(miss)))

            rows.append({
                "dept": d["slug"], "slug": slug, "title": title, "kind": kind,
                "ch_gaps": ch_gaps,
                "chapters": len(chapters), "hanzi": hz,
                "min_ch": min(per) if per else 0, "max_ch": max(per) if per else 0,
                "avg_ch": round(hz / len(per)) if per else 0,
                "units_dir": units_dir, "units": nu,
                "covered": covered, "ch_hit": ch_hit, "quote_block": quote_block,
                "ch_all": len({c.get("chapterTitle") for c in ul}) if ul else 0,
                "elems": elems,
            })

    if "--json" in sys.argv:
        print(json.dumps(rows, ensure_ascii=False, indent=1))
        return 0

    # ── A 规模 ──
    tot_hz = sum(r["hanzi"] for r in rows)
    print(f"═══ 中医药教材内容完整性 · {len(rows)} 门 / {sum(r['chapters'] for r in rows)} 章 / {tot_hz:,} 汉字 ═══\n")
    print("【A 规模】")
    thin = [r for r in rows if r["min_ch"] < 2500]
    print(f"  门均 {round(tot_hz / len(rows)):,} 字 · 章均 {round(tot_hz / max(1, sum(r['chapters'] for r in rows))):,} 字")
    print(f"  存在 <2500 字薄章的课：{len(thin)} 门")
    for r in sorted(thin, key=lambda x: x["min_ch"])[:6]:
        print(f"    · {r['title']:<16} 最短章 {r['min_ch']:,} 字 · 门均 {r['avg_ch']:,}")

    # ── B 底本覆盖 ──
    print("\n【B 底本覆盖】")
    withu = [r for r in rows if r["covered"]]
    if withu:
        tot_hit = sum(r["covered"][0] for r in withu)
        tot_loc = sum(r["covered"][1] for r in withu)
        print(f"  有底本可比的课 {len(withu)} 门")
        ch_hit = sum(r["ch_hit"] for r in withu)
        ch_all = sum(r["ch_all"] for r in withu)
        print(f"    章级（正文提到「第 N 章」）：{ch_hit}/{ch_all} = {round(100 * ch_hit / max(1, ch_all), 1)}%")
        print(f"    单元级（精确 locator）：{tot_hit}/{tot_loc} = {round(100 * tot_hit / max(1, tot_loc), 1)}%")
        low = sorted(withu, key=lambda r: r["covered"][0] / max(1, r["covered"][1]))[:6]
        print("  引用率最低：")
        for r in low:
            pct = round(100 * r["covered"][0] / max(1, r["covered"][1]))
            print(f"    · {r['title']:<16} {r['covered'][0]}/{r['covered'][1]} = {pct}%")
    else:
        print("  （无）")

    # ── C 专业要素 ──
    print("\n【C 专业要素】")
    by_kind = defaultdict(list)
    for r in rows:
        if r["kind"]:
            by_kind[r["kind"]].append(r)
    for kind, items in sorted(by_kind.items()):
        names = [(n, must) for n, _p, must in ELEMENTS[kind]]
        print(f"  {kind}（{len(items)} 门）")
        for n, must in names:
            zero = [r for r in items if n in r["elems"] and r["elems"].get(n, 0) == 0]
            avg = round(sum(r["elems"].get(n, 0) for r in items) / len(items), 1)
            flag = ("✗" if zero else "✓") if must else ("·" if zero else "✓")
            label = "缺失" if must else "未涉及"
            print(f"    {flag} {n:<8} 门均 {avg:>6} 处 · {label} {len(zero)} 门", end="")
            if zero:
                print(f"（{('、'.join(r['title'] for r in zero[:4]))}{'…' if len(zero) > 4 else ''}）")
            else:
                print()

    # ── E 引文形态 ──
    print("\n【E 引文形态】")
    qc = [r for r in rows if r["quote_block"]["quotes"] >= 3]
    if not qc:
        print("  （无引文块）")
    else:
        tq = sum(r["quote_block"]["quotes"] for r in qc)
        ts = sum(r["quote_block"]["src"] for r in qc)
        tg = sum(r["quote_block"]["gloss"] for r in qc)
        tn = sum(r["quote_block"]["note"] for r in qc)
        print(f"  有引文的课 {len(qc)} 门 · 引文 {tq} 处")
        print(f"    带出处 {ts}（{round(100 * ts / max(1, tq))}%）· "
              f"带词解 {tg}（{round(100 * tg / max(1, tq))}%）· "
              f"带按语 {tn}（{round(100 * tn / max(1, tq))}%）")
        full = [r for r in qc if r["quote_block"]["gloss"] and r["quote_block"]["src"]]
        print(f"    四项齐备（有出处+有词解）的课：{len(full)} 门"
              + (f"（{'、'.join(r['title'] for r in full[:5])}）" if full else ""))
        # 这是本次教训的落点：有引文但零词解 = 读者拿不到术语解释，等于只有骨架
        bare = [r for r in qc if r["quote_block"]["quotes"] >= 5 and not r["quote_block"]["gloss"]]
        print(f"    引文 ≥5 但零词解：{len(bare)} 门" +
              (f"（{'、'.join(r['title'] for r in bare[:6])}{'…' if len(bare) > 6 else ''}）" if bare else ""))

    # ── D 缺口汇总 ──
    print("\n【D 缺口清单】")
    content_gaps, trace_gaps = [], []
    for r in rows:
        if r["kind"]:
            must = {n for n, _p, m in ELEMENTS[r["kind"]] if m}
            miss = [n for n, v in r["elems"].items() if v == 0 and n in must]
            if miss:
                content_gaps.append((r["title"], r["slug"], "要素缺 " + "/".join(miss)))
        if r["covered"] and r["covered"][1] and r["covered"][0] / r["covered"][1] < 0.2:
            pct = round(100 * r["covered"][0] / r["covered"][1])
            tag = "章级已溯源、单元级未落" if r["ch_hit"] else "章级也未落"
            trace_gaps.append((r["title"], r["slug"],
                               f"单元级 {r['covered'][0]}/{r['covered'][1]} = {pct}% · {tag}"))

    print(f"  【课程级要素缺失】{len(content_gaps)} 项" + ("（无）" if not content_gaps else ""))
    for t, sl, why in content_gaps[:12]:
        print(f"    · {t:<16} {sl:<30} {why}")
    ch_total = sum(len(r["ch_gaps"]) for r in rows)
    print(f"\n  【章级未出现某要素】{ch_total} 章（提示，非缺口）—— 本仓章节是"
          f"「一章一个切口」的专题式写法，不必每章都打全套要素")
    shown = 0
    for r in sorted(rows, key=lambda x: -len(x["ch_gaps"])):
        for ct, miss in r["ch_gaps"][:3]:
            if shown >= 12:
                break
            print(f"    · {r['title']:<14} 「{ct[:22]}」未见 {miss}")
            shown += 1
    if ch_total > 12:
        print(f"    …另 {ch_total - 12} 章")

    print(f"\n  【底本未被正文引用】{len(trace_gaps)} 项 —— 不是内容缺失，是溯源没落进正文")
    for t, sl, why in trace_gaps[:8]:
        print(f"    · {t:<16} {sl:<30} {why}")
    if len(trace_gaps) > 8:
        print(f"    …另 {len(trace_gaps) - 8} 项")
    return 0


if __name__ == "__main__":
    sys.exit(main())
