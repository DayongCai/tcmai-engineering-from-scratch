'use strict';
/**
 * 第 6 章：脉诊 11,938 + 按诊 3,333 = 15,271、六部、四维、二十八脉、七绝脉与 quiz 结构全部钉死。
 */
const assert = require('node:assert');
const test = require('node:test');
const { analyze } = require('./main.js');

const r = analyze();

test('正文骨架：七个二级节 / 六张表 / 一条篇名级引文', () => {
  assert.strictEqual(r.s.sections.length, 7);
  assert.strictEqual(r.s.tableCount, 6);
  assert.strictEqual(r.s.quotes[0], '素问·脉要精微论');
});

test('脉诊 11,938 + 按诊 3,333 = 15,271，脉诊占 78.2%', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['切诊总字数'], 15271);
  assert.strictEqual(by['脉诊字数'], 11938);
  assert.strictEqual(by['按诊字数'], 3333);
  assert.strictEqual(by['两节相加'], 15271);
  assert.strictEqual(by['脉诊占比'], 78.2);
});

test('六部、诊法六项、平脉三要素、二十八脉由正文现数', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['六部'], 6);
  assert.strictEqual(by['诊法六项'], 6);
  assert.strictEqual(by['平脉三要素'], 3);
  assert.strictEqual(by['脉名数'], 28);
});

test('四维、十四组相兼、七绝脉、六条停手触发', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['四维'], 4);
  assert.strictEqual(by['相兼脉'], 14);
  assert.strictEqual(by['七绝脉'], 7);
  assert.strictEqual(by['停手触发'], 6);
});

test('本章写下的数与现算逐条相等', () => {
  for (const f of r.facts) assert.strictEqual(f.got, f.want, `${f.label}: 现算 ${f.got} ≠ 正文 ${f.want}`);
});

test('quiz 结构：6 题，pre 1 / check 3 / post 2，四选项，解释不少于 30 汉字', () => {
  const q = r.quiz;
  assert.strictEqual(q.total, 6);
  assert.deepStrictEqual(q.stage, { pre: 1, check: 3, post: 2 });
  assert.strictEqual(q.allFourOptions, true);
  assert.ok(q.minExplain >= 30, `最短解释 ${q.minExplain} 汉字`);
});

test('quiz 接地与打散：check 题三道全部接地，答案用满 4 个位置', () => {
  assert.strictEqual(r.quiz.checkGrounded, 3);
  assert.deepStrictEqual(r.quiz.answers, [3, 0, 2, 1, 3, 0]);
  assert.strictEqual(r.quiz.distinctAnswers, 4);
});

test('quiz 不出现旧脚手架名目与「见输出」式解释', () => {
  const raw = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'quiz.json'), 'utf8');
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '见 code/main.js 输出']) {
    assert.ok(!raw.includes(bad), `quiz 仍含「${bad}」`);
  }
});
