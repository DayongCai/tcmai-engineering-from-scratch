#!/usr/bin/env node
/**
 * 第 11 章 温病学发展简史 —— 确定性单元测试
 * 运行: node --test code/main.test.js
 *
 * 断言只落在可对账的结构上：正文规模、四家关键词命中、三条判据表、quiz 契约。
 * 正文一改，数就变，测试立刻红。
 */
'use strict';

const assert = require('node:assert');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');

const { read, shape, families, verdict, criteriaTable, FAMILIES } = require('./main');

const md = read();
const quiz = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'quiz.json'), 'utf8'));

test('正文规模：3133 汉字 / 12 个二级 / 24 行表格 / 20 段', () => {
  const s = shape(md);
  assert.strictEqual(s.hanzi, 3133);
  assert.strictEqual(s.h2, 12);
  assert.strictEqual(s.tables, 24);
  assert.strictEqual(s.paras, 20);
});

test('四组关键词都出现，且数量与钉值一致', () => {
  const fam = families(md);
  assert.deepStrictEqual(fam, { 戾气: 23, 卫气营血: 9, 三焦: 21, 湿热: 7 });
  assert.deepStrictEqual(Object.keys(FAMILIES), ['戾气', '卫气营血', '三焦', '湿热']);
});

test('结构自检：四家各有着落', () => {
  assert.strictEqual(verdict(families(md)), '四家各有着落');
});

test('三条判据表齐全（入口 / 分层 / 治法顺序）', () => {
  const t = criteriaTable(md);
  assert.deepStrictEqual(t, { 入口: true, 分层: true, 治法顺序: true });
});

test('quiz 契约：6 题、四选项、阶段覆盖 pre/check/post', () => {
  assert.strictEqual(quiz.questions.length, 6);
  for (const q of quiz.questions) {
    assert.strictEqual(q.options.length, 4);
    assert.ok(q.correct >= 0 && q.correct < 4);
    assert.ok(q.explain.length > 20, '解析太短：' + q.question);
  }
  const stages = new Set(quiz.questions.map((q) => q.stage));
  assert.deepStrictEqual([...stages].sort(), ['check', 'post', 'pre']);
});

test('quiz 至少 2 道 check 题的正确选项能在正文找到 4 字原词', () => {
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

test('脚本可运行，退出码 0，输出含判断行', () => {
  const { spawnSync } = require('node:child_process');
  const r = spawnSync(process.execPath, ['code/main.js'], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.match(r.stdout, /判断：四家各有着落/);
});
