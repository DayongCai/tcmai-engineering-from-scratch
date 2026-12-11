'use strict';
/**
 * 第 12 章：底本 5.2 四节 3,370 字、6.1 十六症状 27,593 字，与两处判据的存在性逐项钉死。
 * 数字取自 standards/zhenduan/units-邓铁涛第五版.json（只读），正文一改就红。
 */
const assert = require('node:assert');
const test = require('node:test');
const { analyze } = require('./main.js');

const r = analyze();
const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));

test('正文骨架：7 个内容节 / 3 张表 / 13 条带 locator 的引文', () => {
  assert.strictEqual(by['内容节数'], 7);
  assert.strictEqual(r.s.tableCount, 3);
  assert.strictEqual(by['带 locator 的引文'], 13);
});

test('5.2 四节合计 3,370 字 = 1,084 + 958 + 202 + 1,126', () => {
  assert.strictEqual(by['5.2 四节汉字'], 3370);
  assert.strictEqual(by['5.2.1 汉字'], 1084);
  assert.strictEqual(by['5.2.2 汉字'], 958);
  assert.strictEqual(by['5.2.3 汉字'], 202);
  assert.strictEqual(by['5.2.4 汉字'], 1126);
  assert.strictEqual(by['5.2 逐节之和'], by['5.2 四节汉字']);
});

test('6.1 症状鉴别：16 个单元、27,593 字', () => {
  assert.strictEqual(by['6.1 症状单元'], 16);
  assert.strictEqual(by['6.1 汉字合计'], 27593);
});

test('两处判据确实在底本里：门诊诊断栏原句、恶寒发热十四种自陈', () => {
  assert.strictEqual(by['门诊诊断栏原句在底本'], 1);
  assert.strictEqual(by['恶寒发热分证数（底本自陈）'], 14);
});

test('本章写下的每一个数都与现算相等，且正文无模板指纹', () => {
  for (const f of r.facts) assert.strictEqual(f.got, f.want, `${f.label}: 现算 ${f.got} ≠ 正文 ${f.want}`);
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
