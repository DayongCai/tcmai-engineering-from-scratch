'use strict';
/**
 * 第 5 章：五节字数相加、现在症状占比、十问歌十问、九组编排与 quiz 结构全部钉死。
 */
const assert = require('node:assert');
const test = require('node:test');
const { analyze } = require('./main.js');

const r = analyze();

test('正文骨架：七个二级节 / 五张表 / 一条篇名级引文', () => {
  assert.strictEqual(r.s.sections.length, 7);
  assert.strictEqual(r.s.tableCount, 5);
  assert.deepStrictEqual(r.s.quotes, ['景岳全书·十问篇', '景岳全书']);
});

test('五节字数相加 = 14,277，现在症状 12,446 占 87.2%', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['问诊总字数'], 14277);
  assert.strictEqual(by['五节相加'], 14277);
  assert.strictEqual(by['现在症状字数'], 12446);
  assert.strictEqual(by['现在症状占比'], 87.2);
});

test('十问歌十问、现在症状九组由正文现数', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['十问歌问数'], 10);
  assert.strictEqual(by['现在症状组数'], 9);
  assert.deepStrictEqual(r.groups, ['寒热', '汗', '头身', '胸腹', '耳目', '饮食', '睡眠', '二便', '妇女']);
});

test('采集五问、寒热四型、汗八行、记录十列、转诊五条', () => {
  const by = Object.fromEntries(r.facts.map((f) => [f.label, f.got]));
  assert.strictEqual(by['采集五问'], 5);
  assert.strictEqual(by['寒热四型'], 4);
  assert.strictEqual(by['汗的层次'], 8);
  assert.strictEqual(by['记录列数'], 10);
  assert.strictEqual(by['转诊触发'], 5);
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
  assert.deepStrictEqual(r.quiz.answers, [3, 0, 1, 3, 1, 2]);
  assert.strictEqual(r.quiz.distinctAnswers, 4);
});

test('quiz 不出现旧脚手架名目与「见输出」式解释', () => {
  const raw = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'quiz.json'), 'utf8');
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '见 code/main.js 输出']) {
    assert.ok(!raw.includes(bad), `quiz 仍含「${bad}」`);
  }
});
