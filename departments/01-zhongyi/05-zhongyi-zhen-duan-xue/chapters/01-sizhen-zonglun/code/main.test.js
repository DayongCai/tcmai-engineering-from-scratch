'use strict';
/**
 * 第 1 章：正文结构量、引文可核条数与 quiz 契约全部钉死。
 * 正文或 quiz 一改，这里逐条报出是哪一项对不上。
 * 运行：node --test code/main.test.js
 */
const assert = require('node:assert');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { analyze } = require('./main.js');
const { tableByHeader } = require(path.join(__dirname, '..', '..', '_doc.js'));

const r = analyze();

test('正文骨架：4,410 汉字 / 6 节 / 3 表 / 1 条篇名级引文', () => {
  assert.strictEqual(r.s.hanzi, 4410);
  assert.strictEqual(r.s.sections.length, 6);
  assert.strictEqual(r.s.tableCount, 3);
  assert.strictEqual(r.s.quotes.length, 1);
  assert.ok(r.s.quotes.includes('难经·六十一难'));
});

test('生成块不计入：UNITNOTES 之后一个字都不算，正文含两节硬性节', () => {
  assert.ok(!r.s.body.includes('UNITNOTES'));
  assert.ok(!r.s.body.includes('教材小节：逐条落位'));
  assert.ok(r.s.body.includes('## 五、代价与边界'));
  assert.ok(r.s.body.includes('## 六、运行与验证'));
});

test('表格条数与正文所写一致：三原则 4 行 / 三层 3 行 / 四诊 4 行', () => {
  assert.strictEqual(tableByHeader(r.s.tables, '原则').rows.length, 4);
  assert.strictEqual(tableByHeader(r.s.tables, '层次').rows.length, 3);
  assert.strictEqual(tableByHeader(r.s.tables, '诊法').rows.length, 4);
});

test('引文保真：30 条「」底本引语逐字可核，覆盖三个原则小节与第2章开篇', () => {
  assert.strictEqual(r.q.total, 30);
  assert.strictEqual(r.q.ok, 30);
  assert.deepStrictEqual(r.q.bad, []);
  assert.deepStrictEqual(r.q.locs, [
    '教材·第1章·1.2.1', '教材·第1章·1.2.2', '教材·第1章·1.2.3', '教材·第2章·2.1.1',
  ]);
});

test('本章写下的数与现算逐条相等', () => {
  for (const f of r.facts) assert.strictEqual(f.got, f.want, `${f.label}: 现算 ${f.got} ≠ 正文 ${f.want}`);
});

test('quiz 结构：6 题，pre 1 / check 3 / post 2，四选项，解释不少于 30 汉字', () => {
  assert.strictEqual(r.quiz.total, 6);
  assert.deepStrictEqual(r.quiz.stage, { pre: 1, check: 3, post: 2 });
  assert.strictEqual(r.quiz.allFourOptions, true);
  assert.ok(r.quiz.minExplain >= 30, `最短解释 ${r.quiz.minExplain} 汉字`);
});

test('quiz 接地与打散：check 三道都能在正文找到原词，答案落在 4 个不同位置', () => {
  assert.strictEqual(r.quiz.checkGrounded, 3);
  assert.strictEqual(r.quiz.distinctAnswers, 4);
});

test('quiz 不出现旧脚手架名目与「见输出」式解释', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'quiz.json'), 'utf8');
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '见 code/main.js 输出']) {
    assert.ok(!raw.includes(bad), `quiz 仍含「${bad}」`);
  }
});
