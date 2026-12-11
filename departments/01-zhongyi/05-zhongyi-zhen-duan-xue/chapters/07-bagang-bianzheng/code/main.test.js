'use strict';
/**
 * 第 7 章代码契约测试：断言契约，不钉死历史数字。
 *
 * 内容每次修订都会让「当时实测 N 汉字」过期，那种红不是代码坏了，是常量过期。
 * 这里只断言：正文规模、引文逐字接地、quiz 结构、check 正确选项的逐字性、禁词。
 */
const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const HAN = /[\u4e00-\u9fff]/g;
const hz = (s) => (s.match(HAN) || []).length;
const strip = (s) => String(s || '').replace(/[\s\p{P}]/gu, '');

const DIR = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(DIR, 'docs', 'zh.md'), 'utf8');
/** 生成块（UNITNOTES）不属正文：与 _doc.js 同口径，计数前先剔掉 */
const doc = raw.replace(/<!-- UNITNOTES:BEGIN[\s\S]*?<!-- UNITNOTES:END -->/g, '');
const body = strip(doc);
const rawQuiz = JSON.parse(fs.readFileSync(path.join(DIR, 'quiz.json'), 'utf8'));
const qs = Array.isArray(rawQuiz) ? rawQuiz : (rawQuiz.questions || []);
const stage = (n) => qs.filter((q) => (q.stage || q.phase) === n).length;
const run = spawnSync(process.execPath, [path.join(__dirname, 'main.js')], { encoding: 'utf8' });

test('main.js 退出码为 0（引文接地与对标量全部通过）', () => {
  assert.strictEqual(run.status, 0, `退出码 ${run.status}\n${run.stdout}\n${run.stderr}`);
});

test('main.js 有实质输出', () => {
  assert.ok((run.stdout || '').trim().length > 100, 'main.js 打印过短');
});

test('正文规模达契约：≥2,500 汉字、4–8 个二级节、含代价与边界与运行与验证', () => {
  assert.ok(hz(doc) >= 2500, `正文只有 ${hz(doc)} 汉字`);
  const secs = (doc.match(/^## /gm) || []).length;
  assert.ok(secs >= 4 && secs <= 8, `二级节 ${secs} 个`);
  assert.ok(/^##\s*代价与边界/m.test(doc), '缺「代价与边界」');
  assert.ok(/^##\s*运行与验证/m.test(doc), '缺「运行与验证」');
  assert.ok(/免责声明/.test(doc), '缺免责声明');
});

test('H1 是「第 N 章 · 判断句」，判断句 ≥8 汉字', () => {
  const h1 = (doc.match(/^#\s+(.+)$/m) || [])[1] || '';
  const m = h1.match(/^第\s*7\s*章\s*[·・:：]\s*(.+)$/);
  assert.ok(m, `H1 不合格式：${h1}`);
  assert.ok(hz(m[1]) >= 8, `H1 判断句 ${hz(m[1])} 汉字`);
});

test('MOTTO 到《书名·篇名》级', () => {
  const m = doc.match(/\*\*MOTTO:\*\*\s*「[^」]+」——《([^》]+)》/);
  assert.ok(m, 'MOTTO 缺《书名·篇名》');
  assert.ok(m[1].includes('·'), `MOTTO 出处 ${m[1]} 未到篇名`);
});

test('每条「」引文都紧跟 locator，且逐字命中该 locator 的底本 body', () => {
  const cited = [...doc.matchAll(/「([^」]{6,})」\s*（?(教材·第\d+章·\d+\.\d+\.\d+)/g)];
  assert.ok(cited.length >= 40, `带 locator 的引文只有 ${cited.length} 条`);
  const units = path.join(__dirname, '..', '..', '..', '..', '..', '..', 'standards', 'zhenduan', 'units-邓铁涛第五版.json');
  if (!fs.existsSync(units)) return; // 底本未随仓时不判，避免把环境差异判成内容错
  const map = new Map(JSON.parse(fs.readFileSync(units, 'utf8')).units.map((u) => [u.locator, u.body || '']));
  const miss = cited.filter((m) => {
    const b = map.get(m[2]);
    return b === undefined || !strip(b).includes(strip(m[1]));
  });
  assert.deepStrictEqual(miss.map((m) => `${m[1]} → ${m[2]}`), [], '有引文对不上底本 locator');
});

test('quiz 结构：6 题，pre 1 / check 3 / post 2，四选项互异，解释 ≥30 汉字', () => {
  assert.strictEqual(qs.length, 6);
  assert.deepStrictEqual({ pre: stage('pre'), check: stage('check'), post: stage('post') }, { pre: 1, check: 3, post: 2 });
  for (const [i, q] of qs.entries()) {
    const opts = q.options || [];
    assert.strictEqual(opts.length, 4, `第 ${i + 1} 题选项 ${opts.length} 个`);
    assert.strictEqual(new Set(opts.map(String)).size, 4, `第 ${i + 1} 题选项重复`);
    assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 4, `第 ${i + 1} 题答案下标非法`);
    assert.ok(hz(q.explain) >= 30, `第 ${i + 1} 题解释 ${hz(q.explain)} 汉字`);
  }
});

test('check 题正确选项是正文逐字短语（≥6 汉字）', () => {
  const checks = qs.filter((q) => (q.stage || q.phase) === 'check');
  for (const q of checks) {
    const right = strip(q.options[q.correct]);
    assert.ok((right.match(HAN) || []).length >= 6, `check 正确选项过短：${q.options[q.correct]}`);
    assert.ok(body.includes(right), `check 正确选项不是正文逐字短语：${q.options[q.correct]}`);
  }
});

test('答案位置打散（用满 4 个下标）', () => {
  assert.strictEqual(new Set(qs.map((q) => q.correct)).size, 4);
});

test('无旧脚手架与禁词', () => {
  const raw = `${doc}\n${JSON.stringify(rawQuiz)}`;
  for (const bad of ['三辨', '四位面', '单元规模', '本章实测', '本课第', '见 code/main.js 输出', '逐单元读', '这一章要回答什么']) {
    assert.ok(!raw.includes(bad), `残留禁词：${bad}`);
  }
});
