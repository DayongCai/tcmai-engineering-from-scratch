'use strict';
/**
 * 第 11 章：底本层 4,212 字与项目层 38 / 26 / 14 三组计数逐项钉死。
 * 数据取自 standards/zhenduan/ 与 standards/icd11/，正文声明必须与现算一致。
 */
const assert = require('node:assert');
const test = require('node:test');
const { analyze } = require('./main.js');

const r = analyze();
const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));

test('正文骨架：7 个内容节 / 4 张表 / 8 条带 locator 的引文', () => {
  assert.strictEqual(by['内容节数'], 7);
  assert.strictEqual(r.s.tableCount, 4);
  assert.strictEqual(by['带 locator 的引文'], 8);
});

test('底本层：5.1.1 + 5.1.2 + 5.1.3 = 4,212 字', () => {
  assert.strictEqual(by['底本 5.1 三节汉字'], 4212);
});

test('项目层命名表：38 行 = ICD-11 18 + GB/T 16 + 待核 2 + 表头说明 2', () => {
  assert.strictEqual(by['命名行'], 38);
  assert.strictEqual(by['其中 ICD-11'], 18);
  assert.strictEqual(by['其中 GB/T'], 16);
  assert.strictEqual(by['其中待核'], 2);
  assert.strictEqual(by['其中表头与说明行'], 2);
  assert.strictEqual(by['四类之和＝命名行'], by['命名行']);
});

test('项目层病证单元：26 条，去重 18 病名 / 16 证名', () => {
  assert.strictEqual(by['病证单元'], 26);
  assert.strictEqual(by['病名去重'], 18);
  assert.strictEqual(by['证名去重'], 16);
});

test('对账四类：14 = ok 1 + 过窄 5 + 冲突 6 + 缺码 2，不合 8', () => {
  assert.strictEqual(by['带码对账'], 14);
  assert.strictEqual(by['对账 ok'], 1);
  assert.strictEqual(by['对账过窄'], 5);
  assert.strictEqual(by['对账冲突'], 6);
  assert.strictEqual(by['对账缺码'], 2);
  assert.strictEqual(by['对账不合'], 8);
  assert.strictEqual(by['四判之和＝带码对账'], by['带码对账']);
});

test('ICD-11 库规模：定义 2,394 条 / 中文名 1,120 条', () => {
  assert.strictEqual(by['ICD-11 定义条数'], 2394);
  assert.strictEqual(by['ICD-11 中文名条数'], 1120);
});

test('本章写下的每一个数都与现算相等，且正文无模板指纹', () => {
  for (const f of r.facts) assert.strictEqual(f.got, f.want, `${f.label}: 现算 ${f.got} ≠ 正文 ${f.want}`);
  assert.strictEqual(by['禁词命中'], 0);
});

test('quiz 结构：6 题，pre 1 / check 3 / post 2，三道 check 全部接地', () => {
  const q = r.quiz;
  assert.strictEqual(q.total, 6);
  assert.deepStrictEqual(q.stage, { pre: 1, check: 3, post: 2 });
  assert.strictEqual(q.allFourOptions, true);
  assert.strictEqual(q.checkGrounded, 3);
  assert.ok(q.minExplain >= 30, `最短解释 ${q.minExplain} 汉字`);
  assert.ok(q.distinctAnswers >= 3, `答案位置只用了 ${q.distinctAnswers} 种`);
});
