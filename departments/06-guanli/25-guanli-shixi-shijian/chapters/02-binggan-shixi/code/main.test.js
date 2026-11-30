'use strict';
/**
 * 本章验收测试 —— 与 code/main.js 同源：只读本章正文与 quiz，不读 standards 取数表。
 *
 * 2026-11-30 重写。原来的 8 条断言是从「教材单元层」模板带过来的：要求
 * standards/<课>/chapter-map.json + units.json，还要 axes.json 的三辨/位面统计；
 * 而 25 实习 / 26 毕设这两门实践课在手册线上**根本没有单元层数据文件**
 * （目录下只有 axes.json 与 doc-config.json），main.js 也不读 standards。
 * 两边不同源，导致 36+36 章 8 条断言全红。现按 main.js 的实际出口重写：
 * 正文规模、表格、判据命中、算术、quiz 结构、脚本可运行、路径自证。
 * 严格度没有降低：原测试只核 JSON 结构与计数，这里核的是正文与脚本的真实产出。
 */
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const MAIN = path.join(__dirname, 'main.js');
const CH = path.join(__dirname, '..');
const BOOK = path.join(__dirname, '..', '..', '..', 'chapters.json');
const m = require('./main.js');
const r = m.analyze();

test('章号与章题与 chapters.json 一致', () => {
  const book = JSON.parse(fs.readFileSync(BOOK, 'utf8'));
  const ch = book.chapters.find((x) => x.slug === m.SLUG);
  assert.ok(ch, `chapters.json 里没有 ${m.SLUG}`);
  assert.strictEqual(ch.n, m.CHAPTER);
  assert.strictEqual(ch.title, m.TITLE);
});

test('正文规模：汉字、段落、二级节', () => {
  assert.ok(r.hanzi >= 1000, `正文只有 ${r.hanzi} 汉字`);
  assert.ok(r.paragraphs >= 10, `只有 ${r.paragraphs} 段`);
  assert.ok(r.sections.length >= 4 && r.sections.length <= 9, `二级节 ${r.sections.length} 不在 4–9`);
  for (const s of r.sections) assert.ok(String(s).trim().length >= 2, `节标题为空：${JSON.stringify(s)}`);
  assert.ok(r.sections.some((s) => /代价与边界/.test(s)), '缺「代价与边界」小节');
});

test('结构化呈现：表格或列表至少一种，表格形状合法', () => {
  const lists = (m.readDoc().match(/^\s*(?:[-*]|\d+\.)\s+/gm) || []).length;
  assert.ok(r.tables.length + lists >= 1, '正文既没有表格也没有列表');
  for (const t of r.tables) assert.ok(t.cols >= 2 && t.rows >= 1, `表格形状异常：${t.cols}×${t.rows}`);
});

test('判据门禁：每一条都在正文里命中', () => {
  assert.ok(r.gates.length >= 5, `判据点只有 ${r.gates.length} 条`);
  const missed = r.gates.filter((g) => !g.hit).map((g) => g.label);
  assert.deepStrictEqual(missed, [], `未命中的判据：${missed.join('、')}`);
});

test('算术：不得出现 NaN/undefined，等式行必须带数字', () => {
  const lines = r.arith;
  // 这条抓的是真 bug：正文缺 r 或 n 时 t 值会算成 NaN（03-fangan-shixian 就踩过）
  const bad = lines.filter((l) => /NaN|undefined/.test(l));
  assert.deepStrictEqual(bad, [], `算术出现 NaN/undefined：\n${bad.join('\n')}`);
  for (const line of lines.filter((l) => /[=＝]/.test(l))) {
    assert.match(line, /\d/, `算术行没有数字：${line}`);
  }
});

test('quiz：6 题结构合规且 check 题全部接地', () => {
  assert.strictEqual(r.quiz.total, 6);
  assert.ok(r.quiz.stageComplete, 'pre/check/post 三段不齐');
  assert.ok(r.quiz.allFourOptions, '存在非 4 选项的题');
  assert.strictEqual(r.quiz.badCorrect, 0, 'correct 越界');
  assert.ok(r.quiz.minExplain >= 30, `最短解释只有 ${r.quiz.minExplain} 汉字`);
  assert.strictEqual(r.quiz.checkGrounded, r.quiz.checkTotal, 'check 题未全部接地');
});

test('脚本可运行：输出含章题与边界声明', () => {
  const res = spawnSync(process.execPath, [MAIN], { encoding: 'utf8', timeout: 60000 });
  assert.strictEqual(res.status, 0, res.stderr);
  const out = String(res.stdout || '');
  assert.ok(out.length > 400, '输出过短');
  assert.ok(out.includes(m.TITLE), '输出未含章题');
  assert.match(out, /不构成[\s\S]{0,24}(意见|建议|依据)/);
});

test('路径自证：DOC 指向本章 docs/zh.md', () => {
  assert.strictEqual(path.resolve(m.DOC), path.resolve(path.join(CH, 'docs', 'zh.md')));
  assert.ok(fs.existsSync(m.DOC), 'docs/zh.md 不存在');
});
