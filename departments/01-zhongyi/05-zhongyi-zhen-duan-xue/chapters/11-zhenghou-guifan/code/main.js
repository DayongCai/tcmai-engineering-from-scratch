#!/usr/bin/env node
/**
 * 中医诊断学 · 第 11 章 证候规范化分两层：底本讲「怎么辨证」，命名与编码得另立一层
 *
 *   node code/main.js
 *
 * 正文：chapters/11-zhenghou-guifan/docs/zh.md（UNITNOTES 生成块不计入）
 *
 * 现算分三层，逐层标出处：
 *   1. 正文：二级节数、汉字、带 locator 的引文条数、模板指纹
 *   2. 底本层：5.1.1 / 5.1.2 / 5.1.3 三节的汉字合计（units-邓铁涛第五版.json）
 *   3. 项目层：bzu.json 的命名行与病证单元计数、icd-align.json 的对账四类计数、
 *      standards/icd11/ 的定义条数与中文名条数
 * 任一项与正文声明不符，退出码 1。项目层数据只读，不写回。
 */

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { shape, quizSummary } = require(path.join(__dirname, '..', '..', '_doc.js'));

const DIR = path.join(__dirname, '..');
const QUIZ = path.join(DIR, 'quiz.json');
const ROOT = path.join(__dirname, '..', '..', '..', '..', '..', '..');
const STD = path.join(ROOT, 'standards', 'zhenduan');
const ICD11 = path.join(ROOT, 'standards', 'icd11');

const CHAPTER = 11;
const SLUG = '11-zhenghou-guifan';
const TITLE = '证候规范化分两层：底本讲「怎么辨证」，命名与编码得另立一层';
const BANNED = ['\u4e09\u8fa8', '\u56db\u4f4d\u9762', '\u5355\u5143\u89c4\u6a21', '\u672c\u7ae0\u5b9e\u6d4b', '\u9010\u5355\u5143\u8bfb', '\u8fd9\u4e00\u7ae0\u8981\u56de\u7b54\u4ec0\u4e48'];

const readJSON = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function analyze() {
  const s = shape(DIR);

  // 底本层：只取本章声明为据的三节
  const units = readJSON(path.join(STD, 'units-邓铁涛第五版.json')).units;
  const hzOf = (sub) => (units.find((u) => u.sub === sub) || { hanzi: 0 }).hanzi;
  const benDi = ['5.1.1', '5.1.2', '5.1.3'].reduce((a, sub) => a + hzOf(sub), 0);

  // 项目层：命名表与病证单元
  const bzu = readJSON(path.join(STD, 'bzu.json'));
  const status = (x) => String(x.status || '').trim();
  const icd11Rows = bzu.icd.filter((x) => status(x).startsWith('ICD-11')).length;
  const gbtRows = bzu.icd.filter((x) => status(x).includes('GB/T')).length;
  const pendingRows = bzu.icd.filter((x) => status(x).includes('待 WHO')).length;
  const otherRows = bzu.icd.length - icd11Rows - gbtRows - pendingRows;

  // 项目层：对账结果
  const align = readJSON(path.join(STD, 'icd-align.json'));
  const st = align.stat;
  // 项目层：ICD-11 库规模
  const defs = readJSON(path.join(ICD11, 'definitions-en.json'));
  const zh = readJSON(path.join(ICD11, 'zh-names.json'));

  const cites = [...s.body.matchAll(/「([^「」\n]{4,80})」（教材·第\d+章·[0-9.]+）/g)].length;
  const contentSections = s.sections.filter((x) => !/^资料来源|^主要参考/.test(x));

  const facts = [
    { label: '内容节数', got: contentSections.length, want: 7 },
    { label: '正文汉字（不含生成块）', got: s.hanzi, want: 4604 },
    { label: '带 locator 的引文', got: cites, want: 8 },
    { label: '禁词命中', got: BANNED.filter((w) => s.body.includes(w)).length, want: 0 },
    { label: '底本 5.1 三节汉字', got: benDi, want: 4212 },
    { label: '命名行', got: bzu.icd.length, want: 38 },
    { label: '其中 ICD-11', got: icd11Rows, want: 18 },
    { label: '其中 GB/T', got: gbtRows, want: 16 },
    { label: '其中待核', got: pendingRows, want: 2 },
    { label: '其中表头与说明行', got: otherRows, want: 2 },
    { label: '病证单元', got: bzu.units.length, want: 26 },
    { label: '病名去重', got: new Set(bzu.units.map((u) => u.bing)).size, want: 18 },
    { label: '证名去重', got: new Set(bzu.units.map((u) => u.zheng)).size, want: 16 },
    { label: '带码对账', got: st.total, want: 14 },
    { label: '对账 ok', got: st.ok, want: 1 },
    { label: '对账过窄', got: st.narrow, want: 5 },
    { label: '对账冲突', got: st.conflict, want: 6 },
    { label: '对账缺码', got: st.missing, want: 2 },
    { label: '对账不合', got: st.misaligned, want: 8 },
    { label: 'ICD-11 定义条数', got: Object.keys(defs.entries).length, want: 2394 },
    { label: 'ICD-11 中文名条数', got: zh.names.length, want: 1120 },
  ];

  // 分项之和必须回到总数：这是「38 行怎么拆」的自洽检查
  const sumRows = icd11Rows + gbtRows + pendingRows + otherRows;
  const sumVerdicts = st.ok + st.narrow + st.conflict + st.missing;
  facts.push({ label: '四类之和＝命名行', got: sumRows, want: bzu.icd.length });
  facts.push({ label: '四判之和＝带码对账', got: sumVerdicts, want: st.total });

  const quiz = quizSummary(readJSON(QUIZ), s.body);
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
  console.log('※ 教学边界：底本没有「证候规范化」这一章；命名与编码数据属项目侧，只读不改，不构成诊断或编码建议。');

  const bad = r.facts.filter((f) => f.got !== f.want);
  if (bad.length) {
    console.error(`\n✗ ${bad.length} 项与正文不符`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { analyze, CHAPTER, SLUG, TITLE, DIR, QUIZ, STD };
