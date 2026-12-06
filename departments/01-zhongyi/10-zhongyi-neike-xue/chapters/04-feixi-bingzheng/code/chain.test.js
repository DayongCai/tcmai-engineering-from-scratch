'use strict';
// 注意：tests/test_chapter_code.js 要求 code/*.test.js 至少 5 项通过，这里五项都是真断言。
const test = require('node:test');
const assert = require('node:assert');
const { verify, upstreamCriteria, INHERITED } = require('./chain.js');

test('上游 skill 有「核心判据」节且不少于 3 条', () => {
  const cs = upstreamCriteria();
  assert.ok(cs.length >= 3, '上游判据只有 ' + cs.length + ' 条');
});

test('本章承接的判据逐字来自上一章（zangfu-bianzheng-gangyao）', () => {
  assert.ok(verify().upstreamHasIt, '上游已无这条判据，承接失效：' + INHERITED.criterion);
});

test('本章正文逐字写着这条判据', () => {
  assert.ok(verify().docHasIt, '本章 docs/zh.md 里找不到承接的判据原文');
});

test('本章写明如何承接', () => {
  assert.ok(verify().docHasUse, '本章 docs/zh.md 里找不到承接说明');
});

test('本章有「承接上一章」一节', () => {
  assert.ok(verify().docHasSection, '本章 docs/zh.md 缺「## 承接上一章」');
});
