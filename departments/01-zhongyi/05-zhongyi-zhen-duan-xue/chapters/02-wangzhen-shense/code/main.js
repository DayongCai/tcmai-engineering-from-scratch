#!/usr/bin/env node
/**
 * 中医诊断学 · 第 2 章 望诊的七个小节不是七个清单，是一条由整体到局部的读法
 *
 *   node code/main.js
 *   node --test code/main.test.js
 *
 * 正文：chapters/02-wangzhen-shense/docs/zh.md（UNITNOTES 生成块不计入）
 * 底本：standards/zhenduan/units-邓铁涛第五版.json（逐节 OCR 正文，可逐字回查）
 *
 * 本脚本只读三样东西——docs、quiz、底本 JSON，任何一项对不上即 exit 1：
 *   1. 正文骨架（二级节、表、篇名级引文、汉字数）与本章所写一致；
 *   2. 正文里「」内的底本原文，能在同句标注的 教材·第N章·N.M.K 小节里逐字找到；
 *   3. quiz 的题量、阶段、选项、解释与接地（check 题正确项须落在正文里）。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  shape, tableByHeader, numberedItems, quizSummary, grams,
} = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const DIBEN = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'standards', 'zhenduan', 'units-邓铁涛第五版.json');

const CHAPTER = 2;
const SLUG = '02-wangzhen-shense';
const TITLE = '望诊的七个小节不是七个清单，是一条由整体到局部的读法';

const norm = (s) => String(s)
  .replace(/[，,、；;：:。．.！!？?“”"'「」『』（）()＝=\s～~\-—…·]/g, '');

/** 正文里标了 教材·第N章·N.M.K 的「」引语，逐条回到对应小节比对 */
function quotesTrace(body) {
  let units = [];
  try {
    const j = JSON.parse(fs.readFileSync(DIBEN, 'utf8'));
    units = (j.units || []).map((u) => ({ loc: u.locator, body: norm(u.body) }));
  } catch (e) {
    return { total: 0, ok: 0, bad: [`底本读不到：${e.message}`], locs: [] };
  }
  const bad = [];
  const locs = [];
  let total = 0;
  let ok = 0;
  for (const line of String(body).split('\n')) {
    const hit = [...line.matchAll(/教材·第(\d+)章·(\d+)\.(\d+)\.(\d+)/g)]
      .map((m) => `教材·第${m[1]}章·${m[2]}.${m[3]}.${m[4]}`);
    if (!hit.length) continue;
    for (const m of line.matchAll(/「([^」]{4,})」/g)) {
      total += 1;
      const q = norm(m[1]);
      const found = units.filter((u) => hit.includes(u.loc) && u.body.includes(q));
      if (found.length) { ok += 1; locs.push(found[0].loc); } else bad.push(`「${m[1].slice(0, 18)}」@${hit.join('/')}`);
    }
  }
  return { total, ok, bad, locs: [...new Set(locs)].sort() };
}

function analyze() {
  const s = shape(DIR);
  const q = quotesTrace(s.body);
  const quiz = quizSummary(JSON.parse(fs.readFileSync(QUIZ, 'utf8')), s.body);
  const facts = [
    { label: '二级节', got: s.sections.length, want: 6 },
    { label: '表格', got: s.tableCount, want: 3 },
    { label: '正文汉字', got: s.hanzi, want: 4308 },
    { label: '四级行数', got: tableByHeader(s.tables, '级').rows.length, want: 4 },
    { label: '引文可核', got: q.ok, want: q.total },
    { label: 'quiz 题数', got: quiz.total, want: 6 },
    { label: 'check 题接地', got: quiz.checkGrounded, want: 3 },
    { label: '答案位分布', got: quiz.distinctAnswers, want: 4 },
  ];
  return { s, q, quiz, facts };
}

function main() {
  const r = analyze();
  console.log(`中医诊断学 第 ${CHAPTER} 章 · ${TITLE}`);
  console.log(`正文 ${r.s.hanzi} 汉字 · ${r.s.sections.length} 节 · ${r.s.tableCount} 表 · `
    + `篇名级引文 ${r.s.quotes.length} 处（${r.s.quotes.join('、')}）`);
  console.log(`底本引语 ${r.q.total} 条 · 逐字可核 ${r.q.ok} · 覆盖小节 ${r.q.locs.join(' ')}`);
  console.log('');
  for (const f of r.facts) console.log(`  ${f.got === f.want ? '✓' : '✗'} ${f.label} 现算 ${f.got} → 正文 ${f.want}`);
  console.log('');
  console.log(`quiz ${r.quiz.total} 题（pre ${r.quiz.stage.pre} / check ${r.quiz.stage.check} / post ${r.quiz.stage.post}）`);
  console.log(`  答案位置 ${r.quiz.answers.join('/')} · 最短解释 ${r.quiz.minExplain} 汉字`);
  for (const b of r.q.bad) console.log(`  ✗ 引文对不上：${b}`);
  console.log('※ 教学边界：本章为四诊采集流程的教学整理，不构成诊断/辨证依据；数字由正文与底本现算，正文不复述。');
  const fail = r.facts.some((f) => f.got !== f.want) || r.q.bad.length;
  process.exit(fail ? 1 : 0);
}

if (require.main === module) main();

module.exports = { analyze, quotesTrace, CHAPTER, SLUG, TITLE, DIR, QUIZ, DIBEN };
