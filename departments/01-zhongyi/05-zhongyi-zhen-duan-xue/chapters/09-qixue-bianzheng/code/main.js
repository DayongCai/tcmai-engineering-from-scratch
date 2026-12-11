#!/usr/bin/env node
/**
 * 中医诊断学 · 第 9 章 气血津液与病因辨证
 * 课程: chapters/09-qixue-bianzheng/docs/zh.md
 * 数据: 正文 + standards/zhenduan/units-邓铁涛第五版.json（底本单元）
 *
 * 三件事：
 *   1) 从正文现算结构（汉字、二级节、引文、locator）；
 *   2) 每条「……」按紧跟其后的 locator 逐字回查底本 body；
 *   3) 本章声明的对标量（八小组、各节字数、倍数、断文位置）与底本现算比对。
 * 依赖：仅 Node.js 标准库。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DOC = path.join(__dirname, '..', 'docs', 'zh.md');
const UNITS = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'standards', 'zhenduan', 'units-邓铁涛第五版.json');
const CHAPTER = 9;
const TEACH_CH = '4';
const SUBS = ['4.1.1', '4.1.2', '4.1.3', '4.1.4', '4.2.1', '4.2.2', '4.2.3', '4.2.4'];
const TITLE = '气血津液与病因辨证：先分来路，再认载体';

const FENCE = new RegExp('^' + String.fromCharCode(96, 96, 96));
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff]/g;

const readDoc = (f = DOC) => fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const hanzi = (s) => (String(s).match(CJK) || []).length;
const countOf = (s, re) => (String(s).match(re) || []).length;
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function stripFences(text) {
  const out = [];
  let inside = false;
  for (const line of String(text).split('\n')) {
    if (FENCE.test(line)) { inside = !inside; continue; }
    if (!inside) out.push(line);
  }
  return out.join('\n');
}

/** MOTTO 是古书引文，不进教材引文层 */
function stripMotto(text) {
  return String(text).split('\n').filter((l) => !/^>\s*\*\*MOTTO:\*\*/.test(l)).join('\n');
}

const LOC_RE = /教材·第(\d+)章·(\d+\.\d+\.\d+)/g;
const QUOTE_RE = /「([^」]{6,})」/g;
const CITED_RE = /「([^」]{6,})」\s*（?(教材·第\d+章·\d+\.\d+\.\d+)/g;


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

function loadUnits(file = UNITS) {
  if (!fs.existsSync(file)) return null;
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const map = new Map();
  for (const u of raw.units || []) map.set(u.locator, u.body || '');
  return map;
}

const norm = (s) => String(s || '').replace(/\s+/g, '');

function pairQuotes(body) {
  const cited = [...body.matchAll(CITED_RE)].map((m) => ({ quote: m[1], locator: m[2], index: m.index }));
  const citedAt = new Set(cited.map((c) => c.index));
  const loose = [];
  for (const m of body.matchAll(QUOTE_RE)) if (!citedAt.has(m.index)) loose.push({ quote: m[1], index: m.index });
  return { cited, loose };
}

function ground(cited, units) {
  return cited.map((c) => {
    const b = units.get(c.locator);
    if (b === undefined) return { ...c, ok: false, why: '底本无此单元' };
    const ok = norm(b).includes(norm(c.quote));
    return { ...c, ok, why: ok ? '' : '底本该单元逐字不含此句' };
  });
}

function looseHits(loose, units) {
  if (!units) return [];
  const dict = [...units.values()].map(norm);
  return loose.filter((q) => dict.some((v) => v.includes(norm(q.quote))));
}

/** 底本对标量 */
function baseFacts(units) {
  if (!units) return null;
  const hzOf = (s) => hanzi(units.get(`教材·第${TEACH_CH}章·${s}`) || '');
  const lens = Object.fromEntries(SUBS.map((s) => [s, hzOf(s)]));
  const sum = SUBS.reduce((n, s) => n + lens[s], 0);
  const qixue = ['4.2.1', '4.2.2', '4.2.3', '4.2.4'].reduce((n, s) => n + lens[s], 0);
  const ratio = Math.round((lens['4.1.1'] / lens['4.1.2']) * 10) / 10;
  const tail = String(units.get(`教材·第${TEACH_CH}章·4.2.4`) || '').trim().slice(-2);
  return { count: SUBS.length, lens, sum, qixue, ratio, tail };
}

function claims(m, facts) {
  const body = stripFences(stripUnitNotes(readDoc()));
  const out = [];
  if (facts) {
    out.push({ label: `八小组 ${facts.count}`, ok: body.includes('八个小组') && facts.count === 8 });
    out.push({ label: `底本 4.1+4.2 汉字 ${fmt(facts.sum)}`, ok: body.includes(`${fmt(facts.sum)} 汉字`) });
    out.push({ label: `4.1.1 ${fmt(facts.lens['4.1.1'])} 字`, ok: body.includes(`${fmt(facts.lens['4.1.1'])} 字`) });
    out.push({ label: `4.1.2 ${fmt(facts.lens['4.1.2'])} 字`, ok: body.includes(`${fmt(facts.lens['4.1.2'])} 字`) });
    out.push({ label: `4.2 四节 ${fmt(facts.qixue)} 字`, ok: body.includes(`${fmt(facts.qixue)} 字`) });
    out.push({ label: `倍数 ${facts.ratio}`, ok: body.includes(`${facts.ratio} 倍`) });
    out.push({ label: `4.2.4 断在「${facts.tail}」`, ok: facts.tail === '舌苔' && body.includes('在「舌苔」') });
  }
  out.push({ label: `正文二级节 ${m.h2}（4–8）`, ok: m.h2 >= 4 && m.h2 <= 8 });
  out.push({ label: '含「代价与边界」与「运行与验证」', ok: /^##\s*代价与边界/m.test(body) && /^##\s*运行与验证/m.test(body) });
  return out;
}

function analyze() {
  const body = stripFences(stripMotto(stripUnitNotes(readDoc())));
  const m = measure();
  const units = loadUnits();
  const facts = baseFacts(units);
  const { cited, loose } = pairQuotes(body);
  return {
    m, facts, cited, loose, units: !!units,
    grounding: units ? ground(cited, units) : [],
    checks: claims(m, facts),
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
    console.log(`  底本 4.1+4.2：${r.facts.count} 单元 · ${fmt(r.facts.sum)} 汉字 · 4.2 四节 ${fmt(r.facts.qixue)} · 4.1.1/4.1.2 = ${r.facts.ratio} 倍`);
    console.log(`  断文：4.2.4 末二字「${r.facts.tail}」`);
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
  const failed = r.checks.some((c) => !c.ok) || (r.units && (r.grounding.some((g) => !g.ok) || r.stray.length > 0));
  console.log('');
  console.log('教学边界：本章只做病因与气血津液的判据结构整理；不写剂量、不立方药，不给诊断与证候判定，不构成诊断与用药依据');
  return failed;
}

module.exports = { CHAPTER, TEACH_CH, SUBS, TITLE, DOC, analyze, measure, pairQuotes, ground, looseHits, loadUnits, stripFences, hanzi };

if (require.main === module) process.exit(report() ? 1 : 0);
