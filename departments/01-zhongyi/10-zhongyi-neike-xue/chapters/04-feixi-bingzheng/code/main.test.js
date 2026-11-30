'use strict';
/**
 * code/main.test.js —— 章节契约测试（运行时现算，不钉死历史数字）
 *
 * 为什么不写死数字：正文每次修订（哪怕只补一段运行命令）都会让「当时实测 9736 汉字」过期，
 * 那种红不是代码坏了，是常量过期。这里只断言契约本身。
 */
const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HAN = /[\u4e00-\u9fff]/g;
const hz = (s) => (s.match(HAN) || []).length;
const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'zh.md'), 'utf8');
const rawQuiz = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'quiz.json'), 'utf8'));
const qs = Array.isArray(rawQuiz) ? rawQuiz : (rawQuiz.questions || []);
const stage = (n) => qs.filter((q) => (q.stage || q.phase) === n).length;
const run = spawnSync(process.execPath, ['main.js'], { cwd: __dirname, encoding: 'utf8' });

test('main.js 退出码为 0', () => {
  assert.strictEqual(run.status, 0, `main.js 退出码 ${run.status}\n${run.stderr}`);
});

test('main.js 有实质输出', () => {
  assert.ok((run.stdout || '').trim().length > 0, 'main.js 没有任何打印');
});

test('正文规模达契约（≥2500 汉字 · ≥4 个二级节）', () => {
  assert.ok(hz(doc) >= 2500, `正文只有 ${hz(doc)} 汉字`);
  assert.ok((doc.match(/^## /gm) || []).length >= 4, '二级节不足 4 个');
});

test('习题题量与阶段齐备', () => {
  assert.ok(qs.length >= 5, `只有 ${qs.length} 题`);
  assert.ok(stage('pre') >= 1, '缺 pre 题');
  assert.ok(stage('check') >= 3, `check 只有 ${stage('check')} 题`);
  assert.ok(stage('post') >= 2, `post 只有 ${stage('post')} 题`);
});

test('每题 4 个互异选项且答案下标合法', () => {
  for (const [i, q] of qs.entries()) {
    const opts = q.options || q.choices || [];
    assert.strictEqual(opts.length, 4, `第 ${i + 1} 题选项数 ${opts.length}`);
    assert.strictEqual(new Set(opts.map(String)).size, 4, `第 ${i + 1} 题选项重复`);
    const idx = q.correct ?? q.answer;
    assert.ok(Number.isInteger(idx) && idx >= 0 && idx < 4, `第 ${i + 1} 题答案下标非法`);
  }
});

test('每题解释 ≥30 汉字', () => {
  for (const [i, q] of qs.entries()) {
    const ex = q.explain || q.explanation || '';
    assert.ok(hz(ex) >= 30, `第 ${i + 1} 题解释 ${hz(ex)} 汉字`);
  }
});

test('check 题判据能在正文找到（接地 ≥2）', () => {
  const body = doc.replace(/[\s\p{P}]/gu, '');
  const hit = qs.filter((q) => {
    if ((q.stage || q.phase) !== 'check') return false;
    const opt = String((q.options || q.choices || [])[q.correct ?? q.answer] || '').replace(/[\s\p{P}]/gu, '');
    for (let i = 0; i + 4 <= opt.length; i += 1) if (body.includes(opt.slice(i, i + 4))) return true;
    return false;
  });
  assert.ok(hit.length >= 2, `只有 ${hit.length} 道 check 题接地`);
});

test('无旧脚手架指纹', () => {
  const raw = `${doc}\n${JSON.stringify(rawQuiz)}`;
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '见 code/main.js 输出']) {
    assert.ok(!raw.includes(bad), `残留旧脚手架词：${bad}`);
  }
});
