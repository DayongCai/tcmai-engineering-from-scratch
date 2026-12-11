#!/usr/bin/env node
/**
 * 中医诊断学 · 第 6 章 切诊：二十八脉是名号，指下要回答的是位、数、形、势与节律
 *
 *   node code/main.js
 *
 * 正文：chapters/06-qiezhen-maixiang/docs/zh.md（UNITNOTES 生成块不计入）
 *
 * 现算：脉诊 11,938 + 按诊 3,333 = 15,271、脉诊占 78.2%，六部、四维、二十八脉、
 * 七绝脉、十四组相兼、诊法六项、平脉三要素、六条停手触发、七个二级节。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { shape, tableByHeader, quizSummary } = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const CHAPTER = 6;
const SLUG = '06-qiezhen-maixiang';
const TITLE = '切诊：二十八脉是名号，指下要回答的是位、数、形、势与节律';

const num = (s) => Number(String(s).replace(/,/g, ''));
const grab = (text, re) => {
  const m = re.exec(text);
  return m ? num(m[1]) : NaN;
};

const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
function cn2num(s) {
  if (!s) return NaN;
  if (s === '十') return 10;
  if (s.includes('十')) {
    const [h, t] = s.split('十');
    return (h ? CN[h] : 1) * 10 + (t ? CN[t] : 0);
  }
  return CN[s] || NaN;
}

function analyze() {
  const s = shape(DIR);
  const total = grab(s.body, /共\s*([\d,]+)\s*字/);
  const pulse = grab(s.body, /脉诊\s*([\d,]+)\s*字/);
  const press = grab(s.body, /按诊\s*([\d,]+)\s*字/);
  const pct = grab(s.body, /占\s*([\d.]+)%/);
  const six = tableByHeader(s.tables, '右').rows.length * 2;
  const steps = (/时间、体位、指法、举按寻、平息、五十动/.exec(s.body) || [''])[0].split('、').filter(Boolean).length;
  const three = (/平脉的三要素是([^。]+)。/.exec(s.body) || [, ''])[1].split('、').filter(Boolean).length;
  const pulseNames = cn2num((/从([一二三四五六七八九十]+)种脉论述/.exec(s.body) || [, ''])[1]);
  const facts = [
    { label: '切诊总字数', got: total, want: 15271 },
    { label: '脉诊字数', got: pulse, want: 11938 },
    { label: '按诊字数', got: press, want: 3333 },
    { label: '两节相加', got: pulse + press, want: total },
    { label: '脉诊占比', got: pct, want: Number(((pulse / total) * 100).toFixed(1)) },
    { label: '六部', got: six, want: 6 },
    { label: '诊法六项', got: steps, want: 6 },
    { label: '平脉三要素', got: three, want: 3 },
    { label: '脉名数', got: pulseNames, want: 28 },
    { label: '四维', got: tableByHeader(s.tables, '代表脉与指下感').rows.length, want: 4 },
    { label: '相兼脉', got: tableByHeader(s.tables, '相兼脉').rows.length, want: 14 },
    { label: '七绝脉', got: tableByHeader(s.tables, '意义').rows.length, want: 7 },
    { label: '停手触发', got: tableByHeader(s.tables, '触发').rows.length, want: 6 },
    { label: '二级节', got: s.sections.length, want: 7 },
    { label: '正文汉字', got: s.hanzi, want: 8464 },
  ];
  const quiz = quizSummary(JSON.parse(fs.readFileSync(QUIZ, 'utf8')), s.body);
  return { s, facts, quiz, quotes: s.quotes };
}

function main() {
  const r = analyze();
  console.log(`中医诊断学 第 ${CHAPTER} 章 · ${TITLE}`);
  console.log(`正文 ${r.s.hanzi} 汉字 · ${r.s.sections.length} 节 · ${r.s.tableCount} 表 · 引文 ${r.quotes.length} 条`);
  console.log('');
  for (const f of r.facts) console.log(`  ${f.got === f.want ? '✓' : '✗'} ${f.label} 现算 ${f.got} → 正文 ${f.want}`);
  console.log('');
  console.log(`quiz ${r.quiz.total} 题（pre ${r.quiz.stage.pre} / check ${r.quiz.stage.check} / post ${r.quiz.stage.post}）`);
  console.log(`  check 接地 ${r.quiz.checkGrounded} 道 · 答案位置 ${r.quiz.answers.join('/')} · 最短解释 ${r.quiz.minExplain} 汉字`);
  console.log('※ 教学边界：字数只说明教材把篇幅压在哪一半，不代表脉诊的临床权重；本章不构成诊断建议。');
}

if (require.main === module) main();

module.exports = { analyze, CHAPTER, SLUG, TITLE, DIR, QUIZ };
