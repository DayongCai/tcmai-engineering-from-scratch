#!/usr/bin/env node
/**
 * check_handbook_depth.js —— 实践类判断层门（handbook-v2）
 *
 * 与 check_handbook_contract.js（v1 结构门）分工：
 *   v1 问「七节在不在」，v2 问「每节的判断内容够不够」。
 *
 * 判据见 standards/实践类判断层体例.md：
 *   每章 ≥3000 汉字 · 目标 5–8 条 · 步骤 ≥8（含 ≥3 处判错后果）
 *   清单 ≥15（分必做/加分）· 模板 ≥6 字段（含时间戳/执行人/复核人）
 *   失效 ≥6 类且四件齐全 · 考核 ≥3 条 + 1 条一票否决
 *
 * 用法：node scripts/check_handbook_depth.js [--json] [--quiet]
 * 退出码：0 全过；1 有不达标章。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'data', 'handbook');
const asJson = process.argv.includes('--json');
const quiet = process.argv.includes('--quiet');

const HAN = (s) => (String(s || '').match(/[\u4e00-\u9fa5]/g) || []).length;
const arr = (v) => (Array.isArray(v) ? v : []);
const txt = (v) => (Array.isArray(v) ? v.join(' ') : String(v || ''));

const LIMIT = {
  hanzi: 3000, goalMin: 5, goalMax: 8, steps: 8, consequence: 3,
  checklist: 15, fields: 6, failure: 6, assessment: 3,
};
const VETO = /一票否决|否决线|不予通过|直接判不合格/;
const SOFT = /了解|熟悉|掌握|理解|体会/;

const rows = [];
for (const f of fs.readdirSync(DIR).filter((x) => x.endsWith('.json')).sort()) {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  for (const c of arr(j.chapters)) {
    const goal = arr(c.goal), steps = arr(c.steps), chk = arr(c.checklist);
    const tpl = c.template || {};
    const fields = arr(tpl.fields);
    const failure = arr(c.failure);
    const assess = arr(c.assessment);
    const hanzi = HAN(txt(c.problem) + txt(goal) + txt(steps) + txt(chk) +
      txt(fields) + txt(tpl.use) + txt(tpl.name) + txt(failure) + txt(assess));
    const four = failure.filter((x) => arr(x).length >= 4).length;
    const consq = steps.filter((s) => /判错|后果|若.*则|否则|误判/.test(String(s))).length;
    const veto = assess.some((a) => VETO.test(String(a))) || VETO.test(txt(failure));
    const soft = SOFT.test(txt(goal));
    const bad = [];
    if (hanzi < LIMIT.hanzi) bad.push(`汉字 ${hanzi}<${LIMIT.hanzi}`);
    if (goal.length < LIMIT.goalMin || goal.length > LIMIT.goalMax) bad.push(`目标 ${goal.length} 条`);
    if (soft) bad.push('目标含不可核动词');
    if (steps.length < LIMIT.steps) bad.push(`步骤 ${steps.length}<${LIMIT.steps}`);
    if (consq < LIMIT.consequence) bad.push(`判错后果 ${consq}<${LIMIT.consequence}`);
    if (chk.length < LIMIT.checklist) bad.push(`清单 ${chk.length}<${LIMIT.checklist}`);
    if (fields.length < LIMIT.fields) bad.push(`模板字段 ${fields.length}<${LIMIT.fields}`);
    if (four < LIMIT.failure) bad.push(`失效四件 ${four}<${LIMIT.failure}`);
    if (assess.length < LIMIT.assessment) bad.push(`考核 ${assess.length}<${LIMIT.assessment}`);
    if (!veto) bad.push('无否决线');
    rows.push({ file: f, n: c.n, title: c.title, hanzi, goal: goal.length, steps: steps.length,
      consq, chk: chk.length, fields: fields.length, failure: failure.length, four,
      assess: assess.length, veto, bad });
  }
}

if (asJson) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const bad = rows.filter((r) => r.bad.length);
  const tot = rows.reduce((s, r) => s + r.hanzi, 0);
  if (!quiet) {
    console.log(`═══ 实践类判断层（handbook-v2）═══\n`);
    console.log(`  ${rows.length} 章 · 判断层 ${tot.toLocaleString()} 汉字 · 均 ${Math.round(tot / rows.length)} 字/章`);
    for (const r of rows.filter((x) => x.bad.length).sort((a, b) => a.hanzi - b.hanzi)) {
      console.log(`  ✗ ${r.file.replace('.json', '')} 第${r.n}章 ${String(r.hanzi).padStart(4)}字  ${r.bad.join('、')}`);
    }
    console.log(bad.length ? `\n  ✗ ${bad.length} 章未达 v2` : `\n  ✅ ${rows.length} 章全部达 v2`);
  }
}
process.exit(rows.some((r) => r.bad.length) ? 1 : 0);
