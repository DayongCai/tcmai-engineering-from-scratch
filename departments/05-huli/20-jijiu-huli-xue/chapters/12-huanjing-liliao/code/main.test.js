'use strict';
/**
 * 第 12 章：正文规模、表格结构、判据词频与 quiz 结构全部现算后钉住。
 * 正文改一个字、表增删一行、quiz 跑题或答案扎堆，这里都会红。
 */
const assert = require('node:assert');
const test = require('node:test');
const fs = require('node:fs');
const { analyze, tables, paragraphs, sections, hanzi, DOC, CHAPTER, SLUG, TITLE } = require('./main.js');

const r = analyze();
const tableBy = (kw) => {
  const t = r.tables.find((x) => x.header.join('').includes(kw));
  assert.ok(t, `正文里找不到表头含「${kw}」的表`);
  return t;
};

test('章号、章名与正文首行一致', () => {
  assert.strictEqual(CHAPTER, 12);
  assert.strictEqual(SLUG, '12-huanjing-liliao');
  const head = fs.readFileSync(DOC, 'utf8').split(/\r?\n/)[0];
  assert.ok(head.startsWith(`# 第 ${CHAPTER} 章 · `), `正文首行是「${head}」，与章号对不上`);
  assert.ok(TITLE.length >= 4, '章标题过短');
});

test('正文规模与实测一致（段落、汉字、平均）', () => {
  assert.strictEqual(r.paras, 47, `段落数 ${r.paras}`);
  assert.strictEqual(r.docHanzi, 6938, `汉字数 ${r.docHanzi}`);
  assert.strictEqual(r.avgPara, 148, `平均每段 ${r.avgPara}`);
  assert.ok(r.paraHanzi.every((x) => x > 0), '有段落不含汉字');
});

test('六节齐全，节标题不含脚手架名目', () => {
  assert.strictEqual(r.sections.length, 9, `节数 ${r.sections.length}`);
  for (const s of r.sections) assert.ok(!/三辨|四位面|单元规模/.test(s), `节标题含脚手架：${s}`);
  assert.ok(r.sections[0].startsWith('一、'), `首节标题是「${r.sections[0]}」`);
});

test('表格结构逐张钉住（列数、行数、首列）', () => {
  const want = [{"cols":4,"rows":4,"head":"类别 / 仍在起作用的来源 / 第一动作 / 常见错误","first":["中暑","淹溺","电击","冻伤与低温"]},{"cols":4,"rows":4,"head":"级别 / 判据组合 / 去向 / 复检间隔","first":["Ⅰ 濒危","Ⅱ 危重","Ⅲ 急症","Ⅳ 非急症"]},{"cols":3,"rows":5,"head":"时段 / 目标 / 完成标志","first":["0–60 秒","1–3 分钟","3–10 分钟","10–30 分钟","转运前"]},{"cols":4,"rows":4,"head":"位置 / 站位 / 职责 / 禁令","first":["环境位","体表位","记录位","联络位"]},{"cols":3,"rows":7,"head":"列 / 内容 / 特别要求","first":["时刻","来源与时长","皮肤四项","意识与三轴","措施","反应","报告与去向"]},{"cols":4,"rows":4,"head":"顺序 / 做什么 / 为什么在这个位置 / 挪后的后果","first":["一 · 切来源","二 · 四项观察","三 · 定措施","四 · 连续复检"]},{"cols":5,"rows":6,"head":"环节 / 开始的判据 / 停止或转交的判据 / 谁宣布 / 护理要交出的事实","first":["切断来源","物理降温配合","复温配合","皮肤处置","监护","转运"]}];
  assert.strictEqual(r.tables.length, want.length, `表数 ${r.tables.length}`);
  want.forEach((w, i) => {
    assert.strictEqual(r.tables[i].cols, w.cols, `第 ${i + 1} 张表列数`);
    assert.strictEqual(r.tables[i].rows.length, w.rows, `第 ${i + 1} 张表行数`);
    assert.deepStrictEqual(r.tables[i].rows.map((x) => x[0]), w.first, `第 ${i + 1} 张表首列`);
  });
});

test('每张表都是齐整的：列数与表头一致，没有空单元格', () => {
  for (const t of r.tables) {
    for (const row of t.rows) {
      assert.strictEqual(row.length, t.cols, `「${t.header.join('/')}」有行不是 ${t.cols} 列：${row.join('|')}`);
      for (const cell of row) assert.ok(cell.length > 0, `「${t.header.join('/')}」有空单元格`);
    }
  }
});

test('判据词频与正文一致', () => {
  const want = {"切断来源":8,"皮肤四项":8,"环境位":5,"起始时刻":11,"教学设定":4};
  assert.strictEqual(r.terms.length, Object.keys(want).length);
  for (const t of r.terms) assert.strictEqual(t.n, want[t.term], `${t.term}: 现算 ${t.n} ≠ ${want[t.term]}`);
  assert.ok(r.terms.every((t) => t.n > 0), '有判据词在正文里根本没出现');
});

test('quiz 结构：题量、三段、四选项、解释长度、答案下标', () => {
  const q = r.quiz;
  assert.strictEqual(q.total, 7, `题数 ${q.total}`);
  assert.deepStrictEqual(q.stage, {"pre":1,"check":5,"post":1});
  assert.strictEqual(q.allFourOptions, true, '有题不是 4 个选项');
  assert.strictEqual(q.badCorrect, 0, 'correct 下标非法');
  assert.ok(q.minExplain >= 30, `最短解释 ${q.minExplain} 汉字`);
  assert.strictEqual(q.minExplain, 68, '最短解释长度变了（内容被换过）');
  assert.deepStrictEqual(q.answers, [1,3,0,2,1,3,0], '答案序列变了');
  assert.ok(q.distinctAnswers >= 3, `答案只落在 ${q.distinctAnswers} 个位置`);
});

test('quiz 接地：check 题的正确选项能在正文找到原词', () => {
  assert.strictEqual(r.quiz.checkGrounded, 5, `接地 ${r.quiz.checkGrounded} 道`);
  assert.ok(r.quiz.checkGrounded >= 2, '接地不足 2 道');
  for (const it of r.quiz.items) {
    if (it.stage === 'check') assert.ok(it.grounded >= 2, `第 ${it.n} 题只接地 ${it.grounded} 词`);
  }
});

test('quiz 与正文同术语：无脚手架、无剂量数值、无结局数字', () => {
  const raw = fs.readFileSync(require('./main.js').QUIZ, 'utf8');
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测']) assert.ok(!raw.includes(bad), 'quiz 仍含脚手架名目：' + bad);
  for (const u of ['毫克', '毫升', '微克', 'μg']) assert.ok(!raw.includes(u), 'quiz 出现剂量单位：' + u);
  assert.ok(!/[0-9]+(mg|ml|mL)/.test(raw), 'quiz 出现剂量数值');
  for (const r of ['成功率', '存活率', '治愈率', '病死率']) assert.ok(!raw.includes(r), 'quiz 出现结局数字：' + r);
  assert.ok(!/第[0-9]+页/.test(raw), 'quiz 出现页码');
  assert.ok(!raw.includes('见 code/main.js 输出'), 'quiz 让读者去看代码输出');
});

test('段落切分口径稳定：表格行与清单不混入段落', () => {
  const doc = fs.readFileSync(DOC, 'utf8');
  for (const p of paragraphs(doc)) assert.ok(!p.includes('|'), `段落混入表格：${p.slice(0, 20)}`);
  assert.strictEqual(sections(doc).length, r.sections.length);
  assert.strictEqual(tables(doc).length, r.tables.length);
  assert.strictEqual(hanzi(doc), r.docHanzi);
  assert.strictEqual(r.docHanzi > 2000, true, `正文只有 ${r.docHanzi} 汉字，疑似占位稿`);
});
