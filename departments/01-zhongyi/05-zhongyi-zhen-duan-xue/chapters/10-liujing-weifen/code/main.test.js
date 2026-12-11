'use strict';
/**
 * 第 10 章：33 = 20 + 13 的落点分组、四条线的行数、quiz 结构，逐项钉死。
 * 所有期望值都由正文现算，正文一改就会红——这是本章「数与文同源」的执行者。
 */
const assert = require('node:assert');
const test = require('node:test');
const { analyze } = require('./main.js');

const r = analyze();
const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));

test('正文骨架：7 个内容节 / 3 张表 / 5 条定位线', () => {
  assert.strictEqual(r.s.sections.filter((x) => !/^资料来源|^主要参考/.test(x)).length, 7);
  assert.strictEqual(r.s.tableCount, 3);
  assert.strictEqual(by['线的条数'], 5);
});

test('落点合计 33 = 十二经 12 + 奇经 8 + 六经 6 + 卫气营血 4 + 三焦 3', () => {
  assert.strictEqual(by['落点合计'], 33);
  assert.strictEqual(by['十二经脉'], 12);
  assert.strictEqual(by['奇经八脉'], 8);
  assert.strictEqual(by['六经'], 6);
  assert.strictEqual(by['卫气营血'], 4);
  assert.strictEqual(by['三焦'], 3);
});

test('病位 20 与层次 13 相加等于落点合计', () => {
  assert.strictEqual(by['病位合计'], 20);
  assert.strictEqual(by['层次合计'], 13);
  assert.strictEqual(by['病位＋层次'], by['落点合计']);
});

test('本章写下的每一个数都与现算相等', () => {
  for (const f of r.facts) assert.strictEqual(f.got, f.want, `${f.label}: 现算 ${f.got} ≠ 正文 ${f.want}`);
});

test('正文不含模板指纹', () => {
  assert.strictEqual(by['禁词命中'], 0);
});

test('quiz 结构：6 题，pre 1 / check 3 / post 2，四选项，解释不少于 30 汉字', () => {
  const q = r.quiz;
  assert.strictEqual(q.total, 6);
  assert.deepStrictEqual(q.stage, { pre: 1, check: 3, post: 2 });
  assert.strictEqual(q.allFourOptions, true);
  assert.ok(q.minExplain >= 30, `最短解释 ${q.minExplain} 汉字`);
});

test('quiz 接地：三道 check 题的正确选项都能在正文里找到原句', () => {
  assert.strictEqual(r.quiz.checkGrounded, 3);
  assert.ok(r.quiz.distinctAnswers >= 3, `答案位置只用了 ${r.quiz.distinctAnswers} 种`);
});
