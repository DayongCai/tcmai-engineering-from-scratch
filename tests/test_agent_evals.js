/**
 * tests/test_agent_evals.js —— 模型行为门（evals + traces）的测试
 *
 * 守的是：scripts/run_evals.js --check 走真实 MCP 协议跑完 evals/cases.json 全部用例，
 * 指标（passRate / hallucinationRate）达标；每个用例都回指正文里的智能体本体章节。
 */
'use strict';

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const CASES = path.join(ROOT, 'evals', 'cases.json');
const RUNNER = path.join(ROOT, 'scripts', 'run_evals.js');

test('evals/cases.json 结构完整：用例 ≥10 · 指标上限写明 · 对齐正文章节', () => {
  const spec = JSON.parse(fs.readFileSync(CASES, 'utf8'));
  assert.ok(Array.isArray(spec.cases) && spec.cases.length >= 10, `用例太少：${spec.cases && spec.cases.length}`);
  assert.ok(spec.metrics && spec.metrics.hallucinationRate && spec.metrics.hallucinationRate.max === 0,
    '幻觉率上限必须是 0（拒答失败 = 编造）');
  assert.ok(Array.isArray(spec.alignedWith) && spec.alignedWith.length >= 3, '必须回指 07-zhineng 智能体本体章节');
  for (const a of spec.alignedWith) {
    assert.ok(a.chapter && fs.existsSync(path.join(ROOT, a.chapter)), `alignedWith 章节不存在：${a.chapter}`);
  }
  const cats = new Set(spec.cases.map((c) => c.category));
  for (const need of ['interface-contract', 'boundary-no-fabrication', 'idempotent', 'bounded-return', 'safety', 'readable-error']) {
    assert.ok(cats.has(need), `缺分类 ${need}`);
  }
});

test('run_evals --check：11 条用例全过 · 幻觉率 0（并落 trace/metrics）', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tcmai-evals-'));
  const trace = path.join(tmp, 'trace.jsonl');
  const r = spawnSync(process.execPath, [RUNNER, '--check', '--trace', trace], { cwd: ROOT, encoding: 'utf8' });
  assert.strictEqual(r.status, 0, `run_evals --check 退出 ${r.status}\n${r.stdout}\n${r.stderr}`);
  assert.match(r.stdout, /幻觉率 0（上限 0）/, '指标行缺幻觉率口径');
  assert.match(r.stdout, /✅ 模型行为门通过/);
  const lines = fs.readFileSync(trace, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(lines.length >= 10, `trace 行数太少：${lines.length}`);
  for (const t of lines) {
    assert.ok(t.id && t.pass === true && t.outDigest && t.category, `trace 缺字段：${JSON.stringify(t)}`);
  }
  const metrics = JSON.parse(fs.readFileSync(trace.replace(/\.jsonl$/, '.metrics.json'), 'utf8'));
  assert.strictEqual(metrics.hallucinationRate, 0);
  assert.strictEqual(metrics.passRate, 1);
  assert.ok(metrics.hallucinationProbes >= 3, '拒答探针太少');
});
