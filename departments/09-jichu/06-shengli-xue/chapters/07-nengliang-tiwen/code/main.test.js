#!/usr/bin/env node
/**
 * 第 7 章 能量代谢与体温 —— 确定性单元测试
 * 运行: node --test code/main.test.js
 *
 * 断言落在正文实测值与三处关系判别上：散热主力的换位、基础状态的可比条件、
 * 以及「由方向推不出状态」。最后一条是本章写进程序的那个「推不出」。
 */

'use strict';

const assert = require('node:assert');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const {
  KEYWORDS,
  HEAT_PRODUCTION,
  HEAT_LOSS_WAYS,
  read,
  hanzi,
  shape,
  citations,
  judgments,
  keywords,
  boundaryHits,
  heatLossRoute,
  basalComparable,
  inferTemperature,
  main,
} = require('./main');

const md = read();
const quiz = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'quiz.json'), 'utf8'));

test('正文规模：9949 汉字 / 10 个二级 / 10 个三级 / 12 个四级 / 47 行表格 / 56 段', () => {
  const s = shape(md);
  assert.strictEqual(s.hanzi, 9949);
  assert.strictEqual(s.h1, 1);
  assert.strictEqual(s.h2, 10);
  assert.strictEqual(s.h3, 10);
  assert.strictEqual(s.h4, 12);
  assert.strictEqual(s.tables, 47);
  assert.strictEqual(s.paras, 56);
});

test('引文 1 条（篇名级）、加粗判断句 20 条', () => {
  const c = citations(md);
  assert.strictEqual(c.length, 1);
  assert.strictEqual(c[0].book, '生理学');
  assert.match(c[0].part, /^第7章·7\.2/);
  assert.strictEqual(judgments(md).length, 20);
});

test('关键词命中：产热 44 / 散热 42 / 调定点 4 / 基础代谢 9 / 蒸发 8', () => {
  assert.deepStrictEqual(keywords(md), {
    产热: 44,
    散热: 42,
    调定点: 4,
    基础代谢: 9,
    蒸发: 8,
  });
  assert.deepStrictEqual(KEYWORDS, ['产热', '散热', '调定点', '基础代谢', '蒸发']);
});

test('产热器官随状态换位：安静看内脏，活动看骨骼肌', () => {
  assert.match(HEAT_PRODUCTION.安静时, /内脏/);
  assert.match(HEAT_PRODUCTION.活动时, /骨骼肌/);
  assert.deepStrictEqual(HEAT_LOSS_WAYS, ['辐射', '传导', '对流', '蒸发']);
});

test('散热主力随环境换位：温差在则辐射对流，温差消失只剩蒸发', () => {
  assert.strictEqual(heatLossRoute('低于皮肤温度').main, '辐射与传导对流');
  assert.strictEqual(heatLossRoute('接近或高于皮肤温度').main, '蒸发');
  assert.match(heatLossRoute('接近或高于皮肤温度').why, /温差/);
  assert.throws(() => heatLossRoute('未知'), /未知环境条件/);
});

test('基础状态四个条件不一致就不可比', () => {
  assert.deepStrictEqual(basalComparable({ awake: true, fasting: true, thermoneutral: true, relaxed: true }), {
    comparable: true, problems: [],
  });
  const bad = basalComparable({ awake: true, fasting: false, thermoneutral: true, relaxed: false });
  assert.strictEqual(bad.comparable, false);
  assert.deepStrictEqual(bad.problems, ['非空腹', '精神未放松']);
});

test('由产热与散热的方向推不出体温状态（写进程序的「推不出」）', () => {
  const r = inferTemperature({ shivering: true, vasoconstriction: true });
  assert.deepStrictEqual(r.dirs, ['产热增加', '散热减少']);
  assert.match(r.conclusion, /推不出体温状态/);
  assert.throws(() => inferTemperature({}), /没有可用的观察项/);
});

test('边界句与结构小节齐备', () => {
  assert.ok(boundaryHits(md) >= 1);
  assert.match(md, /免责声明/);
  assert.match(md, /^## 代价与边界/m);
});

test('quiz 契约：6 题、pre/check×3/post×2、4 选项、下标跨 3 种、解释 ≥30 汉字', () => {
  const qs = quiz.questions;
  assert.strictEqual(qs.length, 6);
  assert.deepStrictEqual(qs.map((q) => q.stage), ['pre', 'check', 'check', 'check', 'post', 'post']);
  assert.ok(new Set(qs.map((q) => q.correct)).size >= 3);
  for (const [i, q] of qs.entries()) {
    assert.strictEqual(q.options.length, 4);
    assert.deepStrictEqual(new Set(q.options).size, 4, `第 ${i + 1} 题选项重复`);
    assert.ok(q.correct >= 0 && q.correct <= 3);
    assert.ok(hanzi(q.explain) >= 30, `第 ${i + 1} 题 explain 只有 ${hanzi(q.explain)} 汉字`);
    assert.ok(String(q.explanation || '').length >= 10);
  }
});

test('quiz 接地：check 题正确项与正文共享 4 字词组（≥2 道）', () => {
  const clean = md.replace(/[^\u4e00-\u9fff]/g, ' ');
  const grams = new Set();
  for (const seg of clean.split(/\s+/)) {
    for (let i = 0; i + 4 <= seg.length; i += 1) grams.add(seg.slice(i, i + 4));
  }
  let grounded = 0;
  for (const q of quiz.questions) {
    if (q.stage !== 'check') continue;
    const right = q.options[q.correct].replace(/[^\u4e00-\u9fff]/g, ' ');
    if (right.split(/\s+/).some((seg) => {
      for (let i = 0; i + 4 <= seg.length; i += 1) if (grams.has(seg.slice(i, i + 4))) return true;
      return false;
    })) grounded += 1;
  }
  assert.ok(grounded >= 2, `只有 ${grounded} 道 check 题接地`);
});

test('main() 返回的规模与实测一致', () => {
  const r = main();
  assert.strictEqual(r.shape.hanzi, 9949);
  assert.strictEqual(r.ways, 4);
});
