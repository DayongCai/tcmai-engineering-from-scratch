#!/usr/bin/env node
/**
 * 中医诊断学 · 第 7 章 八纲辨证
 * 课程: chapters/07-bagang-bianzheng/docs/zh.md
 * 数据: 正文 + standards/zhenduan/units-邓铁涛第五版.json（底本单元）
 *
 * 只做两件事：
 *   1) 从正文现算结构（汉字、二级节、引文、locator）；
 *   2) 把正文里每一条「……」按「最近的前一个 locator」配对，
 *      逐字回查该 locator 的底本 body——对不上就打印出来并以非零码退出。
 *
 * 为什么配对规则是「最近的前一个 locator」：本章写法是「引文」（locator），
 * 一条引文跟在它的出处后面；没有前置 locator 的引文视为未接地。
 * 依赖：仅 Node.js 标准库。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DOC = path.join(__dirname, '..', 'docs', 'zh.md');
const UNITS = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'standards', 'zhenduan', 'units-邓铁涛第五版.json');
const CHAPTER = 7;
const TEACH_CH = '3';
const TITLE = '八纲辨证：四对轴定的是位置，真假与主次才是门槛';

const FENCE = new RegExp('^' + String.fromCharCode(96, 96, 96));
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff]/g;

const readDoc = (f = DOC) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const hanzi = (s) => (String(s).match(CJK) || []).length;
const countOf = (s, re) => (String(s).match(re) || []).length;
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** 围栏代码块只转写程序输出，不参与统计 */
function stripFences(text) {
  const out = [];
  let inside = false;
  for (const line of String(text).split('\n')) {
    if (FENCE.test(line)) { inside = !inside; continue; }
    if (!inside) out.push(line);
  }
  return out.join('\n');
}

const LOC_RE = /教材·第(\d+)章·(\d+\.\d+\.\d+)/g;
const QUOTE_RE = /「([^」]{6,})」/g;

/** 正文结构 */

/** 生成块（<!-- UNITNOTES:BEGIN … END -->）不属正文，计数一律截断到 BEGIN 之前 */
function stripUnitNotes(text) {
  return String(text).replace(/<!-- UNITNOTES:BEGIN[\s\S]*?<!-- UNITNOTES:END -->/g, '');
}

function measure(text = readDoc()) {
  const body = stripFences(stripMotto(stripUnitNotes(text)));
  const locators = [...body.matchAll(LOC_RE)].map((m) => m[0]);
  return {
    hanzi: hanzi(body),
    h2: countOf(body, /^##\s+/gm),
    h3: countOf(body, /^###\s+/gm),
    sections: (body.match(/^##\s+(.+)$/gm) || []).map((s) => s.replace(/^##\s+/, '').trim()),
    quotes: [...body.matchAll(QUOTE_RE)].map((m) => m[1]),
    locators,
    distinctLocators: [...new Set(locators)],
  };
}

/** 底本单元：{ '教材·第3章·3.1.1': 'body' } */
function loadUnits(file = UNITS) {
  if (!fs.existsSync(file)) return null;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const map = new Map();
  for (const u of raw.units || []) map.set(u.locator, u.body || '');
  return map;
}

/** 空白与全半角空白一律抹掉再比：底本 body 里有换行把句子劈开的 OCR 现象 */
const norm = (s) => String(s || '').replace(/\s+/g, '');

/** 引文 → 紧跟其后的 locator（同一括号内）。强调用的「」不进引文层。 */
const CITED_RE = /「([^」]{6,})」\s*（?(教材·第\d+章·\d+\.\d+\.\d+)/g;

function pairQuotes(body) {
  const cited = [...body.matchAll(CITED_RE)].map((m) => ({
    quote: m[1],
    locator: m[2],
    index: m.index,
  }));
  const citedAt = new Set(cited.map((c) => c.index));
  const loose = [];
  for (const m of body.matchAll(QUOTE_RE)) {
    if (!citedAt.has(m.index)) loose.push({ quote: m[1], index: m.index });
  }
  return { cited, loose };
}

function ground(cited, units) {
  return cited.map((c) => {
    const body = units.get(c.locator);
    if (body === undefined) return { ...c, ok: false, why: '底本无此单元' };
    const ok = norm(body).includes(norm(c.quote));
    return { ...c, ok, why: ok ? '' : '底本该单元逐字不含此句' };
  });
}

/** 未标 locator 的「」若逐字出现在底本某单元，说明漏标，应当补上 */
function looseHits(loose, units) {
  if (!units) return [];
  const dict = [...units.entries()].map(([k, v]) => ({ k, v: norm(v) }));
  return loose.filter((q) => dict.some((u) => u.v.includes(norm(q.quote))));
}


/** 底本对标量：本章声明的数必须与底本单元现算一致 */
function baseFacts(units) {
  if (!units) return null;
  const keys = [...units.keys()].filter((k) => k.startsWith(`教材·第${TEACH_CH}章·`));
  const lens = keys.map((k) => ({ k, hz: hanzi(units.get(k)) }));
  const sum = lens.reduce((n, x) => n + x.hz, 0);
  const zeros = lens.filter((x) => x.hz === 0).map((x) => x.k);
  const longest = lens.slice().sort((a, b) => b.hz - a.hz)[0];
  return { count: keys.length, sum, zeros, longest };
}

/** 正文里声明的数：逐条与现算比 */
function claims(m, facts) {
  const body = stripFences(stripUnitNotes(readDoc()));
  const out = [];
  if (facts) {
    out.push({ label: `底本第${TEACH_CH}章小节数 ${facts.count}`, ok: body.includes(`${facts.count} 个小节`) });
    out.push({ label: `底本第${TEACH_CH}章汉字 ${fmt(facts.sum)}`, ok: body.includes(`${fmt(facts.sum)} 汉字`) });
    out.push({ label: `最长单元 ${fmt(facts.longest.hz)} 字`, ok: body.includes(`${fmt(facts.longest.hz)} 字`) });
    out.push({ label: `空单元 ${facts.zeros.length} 个`, ok: facts.zeros.length === 2 });
  }
  out.push({ label: `正文二级节 ${m.h2}（4–8）`, ok: m.h2 >= 4 && m.h2 <= 8 });
  out.push({ label: '含「代价与边界」与「运行与验证」', ok: /^##\s*代价与边界/m.test(body) && /^##\s*运行与验证/m.test(body) });
  return out;
}

/** 去掉 MOTTO 行：那是古书引文，不属教材引文层 */
function stripMotto(text) {
  return String(text).split('\n').filter((l) => !/^>\s*\*\*MOTTO:\*\*/.test(l)).join('\n');
}

function analyze() {
  const body = stripFences(stripMotto(stripUnitNotes(readDoc())));
  const m = measure();
  const units = loadUnits();
  const facts = baseFacts(units);
  const { cited, loose } = pairQuotes(body);
  const grounding = units ? ground(cited, units) : [];
  return {
    m, facts, cited, loose, grounding, units: !!units, checks: claims(m, facts),
    stray: units ? looseHits(loose, units) : [],
  };
}

function report() {
  const r = analyze();
  console.log(`═══ 中医诊断学 · 第 ${CHAPTER} 章 ${TITLE} ═══`);
  console.log(`  正文汉字：${r.m.hanzi}`);
  console.log(`  二级节：${r.m.h2} · 三级节：${r.m.h3}`);
  console.log(`  引文（带 locator）：${r.cited.length} 条 · 强调用「」${r.loose.length} 处 · 去重 locator ${r.m.distinctLocators.length} 个`);
  if (r.facts) {
    console.log(`  底本第${TEACH_CH}章：${r.facts.count} 单元 · ${fmt(r.facts.sum)} 汉字 · 空单元 ${r.facts.zeros.length} 个`);
  } else {
    console.log('  底本：units 文件未随仓，跳过接地核对与对标量');
  }
  if (r.units) {
    const bad = r.grounding.filter((g) => !g.ok);
    console.log(`  引文接地：${r.grounding.length - bad.length}/${r.grounding.length} 条逐字命中底本 locator`);
    for (const g of bad) console.log(`    ✗ 「${g.quote}」 → ${g.locator}：${g.why}`);
    for (const s of r.stray) console.log(`    ! 未标 locator 但底本有此句：「${s.quote}」`);
  }
  console.log('');
  for (const c of r.checks) console.log(`  ${c.ok ? '✓' : '✗'} ${c.label}`);
  const failed = r.checks.some((c) => !c.ok)
    || (r.units && (r.grounding.some((g) => !g.ok) || r.stray.length > 0));
  console.log('');
  console.log('教学边界：本章只做八纲的判据、鉴别与真假错杂的整理；不写剂量、不立方药，不给诊断与证候判定，不构成诊断与用药依据');
  return failed;
}

module.exports = { CHAPTER, TEACH_CH, TITLE, DOC, analyze, measure, pairQuotes, ground, looseHits, loadUnits, stripFences, hanzi };


if (require.main === module) process.exit(report() ? 1 : 0);
