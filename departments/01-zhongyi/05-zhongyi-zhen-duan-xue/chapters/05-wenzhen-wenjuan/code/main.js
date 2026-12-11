#!/usr/bin/env node
/**
 * 中医诊断学 · 第 5 章 问诊：十问歌是十问，现在症状一节按九组排完
 *
 *   node code/main.js
 *
 * 正文：chapters/05-wenzhen-wenjuan/docs/zh.md（UNITNOTES 生成块不计入）
 *
 * 现算：五节字数 217 + 790 + 137 + 687 + 12,446 = 14,277、现在症状占 87.2%、
 * 十问歌的十问、现在症状的九组，以及五问采集、十列记录、五条转诊触发、七个二级节。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { shape, tableByHeader, quizSummary } = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const CHAPTER = 5;
const SLUG = '05-wenzhen-wenjuan';
const TITLE = '问诊：十问歌是十问，现在症状一节按九组排完';

const num = (s) => Number(String(s).replace(/,/g, ''));
const grab = (text, re) => {
  const m = re.exec(text);
  return m ? num(m[1]) : NaN;
};

function analyze() {
  const s = shape(DIR);
  const total = grab(s.body, /共\s*([\d,]+)\s*字/);
  const parts = [
    grab(s.body, /一般情况\s*([\d,]+)/),
    grab(s.body, /生活史\s*([\d,]+)/),
    grab(s.body, /家族与既往\s*([\d,]+)/),
    grab(s.body, /起病\s*([\d,]+)/),
    grab(s.body, /现在症状\s*([\d,]+)/),
  ];
  const present = grab(s.body, /现在症状一节\s*([\d,]+)\s*字/);
  const pct = grab(s.body, /占\s*([\d.]+)%/);
  const song = /(一问寒热二问汗[^」]*)/.exec(s.body);
  const tenQuestions = song ? new Set(song[1].match(/[一二三四五六七八九十]/g) || []).size : NaN;
  const groupText = /按([^，。]+)九组/.exec(s.body);
  const groups = groupText ? groupText[1].split('、').filter(Boolean) : [];
  const facts = [
    { label: '问诊总字数', got: total, want: 14277 },
    { label: '五节相加', got: parts.reduce((a, b) => a + b, 0), want: total },
    { label: '现在症状字数', got: present, want: 12446 },
    { label: '现在症状占比', got: pct, want: Number(((present / total) * 100).toFixed(1)) },
    { label: '十问歌问数', got: tenQuestions, want: 10 },
    { label: '现在症状组数', got: groups.length, want: 9 },
    { label: '采集五问', got: tableByHeader(s.tables, '问什么').rows.length, want: 5 },
    { label: '寒热四型', got: tableByHeader(s.tables, '主病方向').rows.length, want: 4 },
    { label: '汗的层次', got: tableByHeader(s.tables, '判据').rows.length, want: 8 },
    { label: '记录列数', got: tableByHeader(s.tables, '字段').rows.length, want: 10 },
    { label: '转诊触发', got: tableByHeader(s.tables, '触发').rows.length, want: 5 },
    { label: '二级节', got: s.sections.length, want: 7 },
    { label: '正文汉字', got: s.hanzi, want: 7185 },
  ];
  const quiz = quizSummary(JSON.parse(fs.readFileSync(QUIZ, 'utf8')), s.body);
  return { s, facts, quiz, quotes: s.quotes, groups };
}

function main() {
  const r = analyze();
  console.log(`中医诊断学 第 ${CHAPTER} 章 · ${TITLE}`);
  console.log(`正文 ${r.s.hanzi} 汉字 · ${r.s.sections.length} 节 · ${r.s.tableCount} 表 · 引文 ${r.quotes.length} 条`);
  console.log('');
  for (const f of r.facts) console.log(`  ${f.got === f.want ? '✓' : '✗'} ${f.label} 现算 ${f.got} → 正文 ${f.want}`);
  console.log('');
  console.log(`现在症状九组：${r.groups.join('、')}`);
  console.log(`quiz ${r.quiz.total} 题（pre ${r.quiz.stage.pre} / check ${r.quiz.stage.check} / post ${r.quiz.stage.post}）`);
  console.log(`  check 接地 ${r.quiz.checkGrounded} 道 · 答案位置 ${r.quiz.answers.join('/')} · 最短解释 ${r.quiz.minExplain} 汉字`);
  console.log('※ 教学边界：字数只说明教材把判据压在哪一节，不代表问诊各节的临床权重；本章不构成诊断建议。');
}

if (require.main === module) main();

module.exports = { analyze, CHAPTER, SLUG, TITLE, DIR, QUIZ };
