#!/usr/bin/env node
/**
 * 中医诊断学 · 第 12 章 诊断误差不生于判断力，生于病案里少写的那一栏
 *
 *   node code/main.js
 *
 * 正文：chapters/12-zhenduan-wucha/docs/zh.md（UNITNOTES 生成块不计入）
 *
 * 现算分两层：
 *   1. 正文：二级节数、汉字、带 locator 的引文、模板指纹
 *   2. 底本：5.2 四节汉字合计与逐节字数、6.1 的症状单元数与汉字合计，
 *      以及两处判据是否真在底本里（门诊格式的诊断栏、恶寒发热的「十四种」自陈）
 * 任一项与正文声明不符，退出码 1。底本只读，不写回。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { shape, quizSummary } = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const ROOT = path.join(__dirname, '..', '..', '..', '..', '..', '..');
const UNITS = path.join(ROOT, 'standards', 'zhenduan', 'units-邓铁涛第五版.json');

const CHAPTER = 12;
const SLUG = '12-zhenduan-wucha';
const TITLE = '诊断误差不生于判断力，生于病案里少写的那一栏';
const BANNED = ['\u4e09\u8fa8', '\u56db\u4f4d\u9762', '\u5355\u5143\u89c4\u6a21', '\u672c\u7ae0\u5b9e\u6d4b', '\u9010\u5355\u5143\u8bfb', '\u8fd9\u4e00\u7ae0\u8981\u56de\u7b54\u4ec0\u4e48'];

const CN = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** 「十四」→14、「二十」→20：只处理两字以内的常用数 */
function cn2num(s) {
  if (/^\d+$/.test(s)) return Number(s);
  if (s === '十') return 10;
  if (s.startsWith('十')) return 10 + (CN[s[1]] || 0);
  if (s.endsWith('十')) return (CN[s[0]] || 0) * 10;
  return CN[s] || 0;
}

function analyze() {
  const s = shape(DIR);
  const all = JSON.parse(fs.readFileSync(UNITS, 'utf8')).units;
  const unit = (sub) => all.find((u) => u.sub === sub) || { hanzi: 0, body: '' };

  const bingan = ['5.2.1', '5.2.2', '5.2.3', '5.2.4'];
  const binganHz = bingan.reduce((a, sub) => a + unit(sub).hanzi, 0);
  const symptomUnits = all.filter((u) => /^6\.1\.\d+$/.test(u.sub));
  const symptomHz = symptomUnits.reduce((a, u) => a + u.hanzi, 0);

  // 门诊格式的诊断栏：底本 5.2.4 原句
  const diagLine = unit('5.2.4').body.includes('诊断：（病名后的括号内写证型）') ? 1 : 0;
  // 恶寒发热的分证数：底本 6.1.1 自陈「以上十四种常见病证…」
  const m = unit('6.1.1').body.match(/以上([一二三四五六七八九十\d]+)种常见病证/);
  const coldTypeCount = m ? cn2num(m[1]) : 0;

  const cites = [...s.body.matchAll(/「([^「」\n]{4,80})」（教材·第\d+章·[0-9.]+）/g)].length;
  const contentSections = s.sections.filter((x) => !/^资料来源|^主要参考/.test(x));

  const facts = [
    { label: '内容节数', got: contentSections.length, want: 7 },
    { label: '正文汉字（不含生成块）', got: s.hanzi, want: 4545 },
    { label: '带 locator 的引文', got: cites, want: 13 },
    { label: '禁词命中', got: BANNED.filter((w) => s.body.includes(w)).length, want: 0 },
    { label: '5.2 四节汉字', got: binganHz, want: 3370 },
    { label: '5.2.1 汉字', got: unit('5.2.1').hanzi, want: 1084 },
    { label: '5.2.2 汉字', got: unit('5.2.2').hanzi, want: 958 },
    { label: '5.2.3 汉字', got: unit('5.2.3').hanzi, want: 202 },
    { label: '5.2.4 汉字', got: unit('5.2.4').hanzi, want: 1126 },
    { label: '5.2 逐节之和', got: ['5.2.1', '5.2.2', '5.2.3', '5.2.4'].map((x) => unit(x).hanzi).reduce((a, b) => a + b, 0), want: binganHz },
    { label: '6.1 症状单元', got: symptomUnits.length, want: 16 },
    { label: '6.1 汉字合计', got: symptomHz, want: 27593 },
    { label: '门诊诊断栏原句在底本', got: diagLine, want: 1 },
    { label: '恶寒发热分证数（底本自陈）', got: coldTypeCount, want: 14 },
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
  console.log('※ 教学边界：四条误差来源是从底本要求与鉴别结构抽出的，底本无「误差」专节；本章不构成诊断或病案质量评定依据。');

  const bad = r.facts.filter((f) => f.got !== f.want);
  if (bad.length) {
    console.error(`\n✗ ${bad.length} 项与正文不符`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { analyze, CHAPTER, SLUG, TITLE, DIR, QUIZ, UNITS };
