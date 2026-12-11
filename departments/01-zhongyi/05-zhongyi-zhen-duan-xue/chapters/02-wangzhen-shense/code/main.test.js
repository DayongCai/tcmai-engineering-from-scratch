'use strict';
/**
 * 第 2 章：正文结构量、引文可核条数与 quiz 契约全部钉死。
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

test('正文骨架：4,308 汉字 / 6 节 / 3 表 / 3 条篇名级引文', () => {
  assert.strictEqual(r.s.hanzi, 4308);
  assert.strictEqual(r.s.sections.length, 6);
  assert.strictEqual(r.s.tableCount, 3);
  assert.deepStrictEqual(r.s.quotes, ['素问·脉要精微论', '丹溪心法', '望诊遵经']);
});

test('生成块不计入，正文含「代价与边界」与「运行与验证」两节', () => {
  assert.ok(!r.s.body.includes('UNITNOTES'));
  assert.ok(!r.s.body.includes('教材小节：逐条落位'));
  assert.ok(r.s.body.includes('## 五、代价与边界'));
  assert.ok(r.s.body.includes('## 六、运行与验证'));
});

test('表格条数与正文所写一致：四级 4 行 / 三档 3 行 / 五色 5 行', () => {
  assert.strictEqual(tableByHeader(r.s.tables, '级').rows.length, 4);
  assert.strictEqual(tableByHeader(r.s.tables, '档').rows.length, 3);
  assert.strictEqual(tableByHeader(r.s.tables, '色').rows.length, 5);
});

test('引文保真：38 条「」底本引语逐字可核，覆盖望诊七个小节', () => {
  assert.strictEqual(r.q.total, 38);
  assert.strictEqual(r.q.ok, 38);
  assert.deepStrictEqual(r.q.bad, []);
  assert.deepStrictEqual(r.q.locs, [
    '教材·第2章·2.1.1', '教材·第2章·2.1.2', '教材·第2章·2.1.3', '教材·第2章·2.1.4',
    '教材·第2章·2.1.5', '教材·第2章·2.1.6', '教材·第2章·2.1.7',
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

test('quiz 不出现旧脚手架名目', () => {
  const raw = fs.readFileSync(path.join(__dirname, '..', 'quiz.json'), 'utf8');
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '见 code/main.js 输出']) {
    assert.ok(!raw.includes(bad), `quiz 仍含「${bad}」`);
  }
});
