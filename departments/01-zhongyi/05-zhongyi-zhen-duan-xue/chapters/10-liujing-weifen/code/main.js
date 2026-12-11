#!/usr/bin/env node
/**
 * 中医诊断学 · 第 10 章 经络定病位、三套坐标定层次：二十条经脉与十三个节点压不进一个证名
 *
 *   node code/main.js
 *
 * 正文：chapters/10-liujing-weifen/docs/zh.md（UNITNOTES 生成块不计入）
 *
 * 现算：正文二级节数与汉字、引文条数；「线—落点数」表的行数与各行落点数之和
 * （十二经 12 + 奇经 8 + 六经 6 + 卫气营血 4 + 三焦 3），以及 quiz 结构。
 * 任一项与正文声明不符，退出码 1。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { shape, tableByHeader, quizSummary } = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const CHAPTER = 10;
const SLUG = '10-liujing-weifen';
const TITLE = '经络定病位、三套坐标定层次：二十条经脉与十三个节点压不进一个证名';

const BANNED = ['\u4e09\u8fa8', '\u56db\u4f4d\u9762', '\u5355\u5143\u89c4\u6a21', '\u672c\u7ae0\u5b9e\u6d4b', '\u9010\u5355\u5143\u8bfb', '\u8fd9\u4e00\u7ae0\u8981\u56de\u7b54\u4ec0\u4e48'];

function analyze() {
  const s = shape(DIR);
  const t = tableByHeader(s.tables, '落点数');
  const num = (row) => Number(String(row[1] || '').replace(/[^0-9]/g, ''));
  const byLine = Object.fromEntries(t.rows.map((r) => [r[0], num(r)]));
  const total = t.rows.reduce((a, r) => a + num(r), 0);
  const position = (byLine['十二经脉'] || 0) + (byLine['奇经八脉'] || 0);
  const level = (byLine['六经'] || 0) + (byLine['卫气营血'] || 0) + (byLine['三焦'] || 0);
  const cites = [...s.body.matchAll(/「[^」\n]{4,80}」（教材·第\d+章·[0-9.]+）/g)].length;
  const contentSections = s.sections.filter((x) => !/^资料来源|^主要参考/.test(x));

  const facts = [
    { label: '线的条数', got: t.rows.length, want: 5 },
    { label: '落点合计', got: total, want: 33 },
    { label: '十二经脉', got: byLine['十二经脉'], want: 12 },
    { label: '奇经八脉', got: byLine['奇经八脉'], want: 8 },
    { label: '六经', got: byLine['六经'], want: 6 },
    { label: '卫气营血', got: byLine['卫气营血'], want: 4 },
    { label: '三焦', got: byLine['三焦'], want: 3 },
    { label: '病位合计', got: position, want: 20 },
    { label: '层次合计', got: level, want: 13 },
    { label: '病位＋层次', got: position + level, want: total },
    { label: '内容节数', got: contentSections.length, want: 7 },
    { label: '正文汉字（不含生成块）', got: s.hanzi, want: 5718 },
    { label: '带 locator 的引文', got: cites, want: 33 },
    { label: '禁词命中', got: BANNED.filter((w) => s.body.includes(w)).length, want: 0 },
  ];
  const quiz = quizSummary(JSON.parse(fs.readFileSync(QUIZ, 'utf8')), s.body);
  return { s, facts, quiz, cites };
}

function main() {
  const r = analyze();
  console.log(`中医诊断学 第 ${CHAPTER} 章 · ${TITLE}`);
  console.log(`正文 ${r.s.hanzi} 汉字 · ${r.s.sections.length} 个二级节 · ${r.s.tableCount} 张表 · 带 locator 的引文 ${r.cites} 条`);
  console.log('');
  for (const f of r.facts) console.log(`  ${f.got === f.want ? '✓' : '✗'} ${f.label} 现算 ${f.got} → 正文 ${f.want}`);
  console.log('');
  console.log(`quiz ${r.quiz.total} 题（pre ${r.quiz.stage.pre} / check ${r.quiz.stage.check} / post ${r.quiz.stage.post}）`);
  console.log(`  check 接地 ${r.quiz.checkGrounded} 道 · 答案位置 ${r.quiz.answers.join('/')} · 最短解释 ${r.quiz.minExplain} 汉字`);
  console.log('※ 教学边界：四条线之间没有换算表，底本也没有；本章只做定位与记录，不构成诊断或治疗建议。');

  const bad = r.facts.filter((f) => f.got !== f.want);
  if (bad.length) {
    console.error(`\n✗ ${bad.length} 项与正文不符`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { analyze, CHAPTER, SLUG, TITLE, DIR, QUIZ };
