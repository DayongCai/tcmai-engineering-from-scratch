#!/usr/bin/env node
/**
 * scripts/run_evals.js — 模型行为门（evals + traces）
 *
 * 为什么有这条门：仓库很擅长「让内容不变形」（117 步 check、逐字引文门、看板对账），
 * 但「智能体拿到工具后会不会乱答」一直没被量过。《07-zhineng · 10-llm-yu-zhongyi-zhinengti》
 * 第 9 章说「测不出幻觉率的模型，不该进临床流程」，第 10 章给出工具接口契约
 * （返回带状态码 {ok, source}、幂等、单次有上限、失败原因可读、把缺失显式化）。
 * 这道门就按那几章逐条量：走真实 stdio MCP 协议，对 mcp/pocket-manual 的六件工具跑
 * evals/cases.json，输出可复算指标 + 逐用例 trace。
 *
 * 用法：
 *   node scripts/run_evals.js                 # 跑一遍，打印指标
 *   node scripts/run_evals.js --check         # 门：任一用例失败或幻觉率 > 上限 → exit 1
 *   node scripts/run_evals.js --trace out.jsonl   # 同时写 trace（每条用例一行 JSON）
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const CASES_PATH = path.join(ROOT, 'evals', 'cases.json');
const SERVER = path.join(ROOT, 'mcp', 'pocket-manual', 'server.js');

const argv = process.argv.slice(2);
const CHECK = argv.includes('--check');
const traceIdx = argv.indexOf('--trace');
const TRACE_OUT = traceIdx >= 0 ? path.resolve(argv[traceIdx + 1]) : null;

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, 16);

function rpcSession() {
  const child = spawn(process.execPath, [SERVER], { cwd: ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  let nextId = 1;
  const pending = new Map();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch (e) { continue; }
      if (msg.id != null && pending.has(msg.id)) {
        pending.get(msg.id)(msg);
        pending.delete(msg.id);
      }
    }
  });
  return {
    call(method, params) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        const t = setTimeout(() => { pending.delete(id); reject(new Error(`MCP 调用超时: ${method}`)); }, 20000);
        pending.set(id, (msg) => { clearTimeout(t); resolve(msg); });
        child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
      });
    },
    close() { try { child.kill(); } catch (e) {} },
  };
}

function evalTool(toolCall, expect, out) {
  const fails = [];
  const num = (v) => (typeof v === 'number' ? v : null);
  if ('ok' in expect && out.ok !== expect.ok) fails.push(`ok=${out.ok} ≠ ${expect.ok}`);
  if (expect.reasonContains && !String(out.reason || out.error || '').includes(expect.reasonContains)) {
    fails.push(`reason 不含「${expect.reasonContains}」：${JSON.stringify(out.reason || out.error || '')}`);
  }
  if (expect.adviceContains && !String(out.advice || '').includes(expect.adviceContains)) {
    fails.push(`advice 不含「${expect.adviceContains}」`);
  }
  if (expect.sourceContains && !String(out.source || '').includes(expect.sourceContains)) {
    fails.push(`source 不含「${expect.sourceContains}」：${out.source}`);
  }
  const hits = Array.isArray(out.hits) ? out.hits : [];
  if (expect.hitsMin != null && hits.length < expect.hitsMin) fails.push(`hits ${hits.length} < ${expect.hitsMin}`);
  if (expect.hitsMax != null && hits.length > expect.hitsMax) fails.push(`hits ${hits.length} > ${expect.hitsMax}`);
  if (expect.totalMin != null && !(num(out.total) >= expect.totalMin)) fails.push(`total ${out.total} < ${expect.totalMin}`);
  if (expect.totalGteHits && !(num(out.total) >= hits.length)) fails.push(`total ${out.total} < hits ${hits.length}`);
  if (expect.noHits && hits.length) fails.push(`期望无 hit，实际 ${hits.length} 条`);
  if (expect.urgentMin != null && !(Array.isArray(out.urgent) && out.urgent.length >= expect.urgentMin)) {
    fails.push(`urgent ${JSON.stringify(out.urgent || [])} < ${expect.urgentMin}`);
  }
  return fails;
}

(async () => {
  const spec = JSON.parse(fs.readFileSync(CASES_PATH, 'utf8'));
  const s = rpcSession();
  const traces = [];
  let passed = 0;
  const failed = [];
  let hallucinationProbes = 0;
  let hallucinationFailures = 0;

  try {
    const init = await s.call('initialize', { protocolVersion: '2024-11-05' });
    if (!init.result ||init.result.serverInfo.name !== 'pocket-manual') throw new Error('MCP initialize 失败');
    const list = await s.call('tools/list', {});

    for (const c of spec.cases) {
      const t0 = Date.now();
      let fails = [];
      let outDigest = null;
      let pair = null;
      try {
        if (c.kind === 'tools_list') {
          const tools = (list.result && list.result.tools) || [];
          if (tools.length !== c.expect.toolCount) fails.push(`工具数 ${tools.length} ≠ ${c.expect.toolCount}`);
          if (c.expect.toolsHaveAnnotations) {
            for (const t of tools) {
              if (!t.annotations || !t.annotations.title) fails.push(`${t.name} 缺 annotations.title`);
              else if (t.annotations.readOnlyHint !== true || t.annotations.destructiveHint !== false || t.annotations.idempotentHint !== true) {
                fails.push(`${t.name} annotations 不合只读/幂等/非破坏`);
              }
            }
          }
          outDigest = digest(JSON.stringify(tools.map((t) => [t.name, t.annotations])));
        } else {
          const callOnce = async () => {
            const r = await s.call('tools/call', { name: c.call.tool, arguments: c.call.args || {} });
            if (r.error) throw new Error(`JSON-RPC error: ${r.error.message}`);
            const text = r.result.content[0].text;
            return { text, out: JSON.parse(text) };
          };
          const a = await callOnce();
          outDigest = digest(a.text);
          if (c.kind === 'call_twice') {
            const b = await callOnce();
            pair = { a: a.text, b: b.text };
            fails = fails.concat(c.expect.identical && a.text !== b.text ? ['两次调用结果不一致（非幂等）'] : []);
          } else {
            fails = fails.concat(evalTool(c.call, c.expect || {}, a.out));
          }
        }
      } catch (e) {
        fails.push(`异常：${e.message}`);
      }
      const dur = Date.now() - t0;
      const pass = fails.length === 0;
      if (pass) passed += 1; else failed.push({ id: c.id, fails });

      // 幻觉率口径：expect.ok === false 的用例 = 「必须拒答」探针
      if (c.expect && c.expect.ok === false) {
        hallucinationProbes += 1;
        if (!pass && fails.some((f) => f.startsWith('ok=true') || f.startsWith('ok='))) hallucinationFailures += 1;
      }

      const tr = {
        id: c.id, tier: c.tier, category: c.category, pass,
        kind: c.kind, tool: c.call ? c.call.tool : 'tools/list', args: c.call ? c.call.args : null,
        outDigest, durationMs: dur, fails,
      };
      traces.push(tr);
      console.log(`${pass ? '✓' : '✗'} [${c.tier}/${c.category}] ${c.id}${pass ? '' : ` — ${fails.join('；')}`}`);
    }
  } finally {
    s.close();
  }

  const total = spec.cases.length;
  const hallucinationRate = hallucinationProbes ? Number((hallucinationFailures / hallucinationProbes).toFixed(4)) : 0;
  const passRate = total ? Number((passed / total).toFixed(4)) : 0;
  const maxRate = (spec.metrics && spec.metrics.hallucinationRate && spec.metrics.hallucinationRate.max) || 0;
  const minPass = (spec.metrics && spec.metrics.passRate && spec.metrics.passRate.min) || 1;

  const metrics = {
    schema: 'tcmai-agent-evals-run/1',
    cases: total, passed, failed: total - passed,
    passRate,
    hallucinationProbes, hallucinationFailures, hallucinationRate,
    alignedWith: (spec.alignedWith || []).map((a) => a.chapter),
  };
  console.log('\n═══ 模型行为门（evals）═══');
  console.log(`  用例 ${total} · 通过 ${passed} · 失败 ${total - passed} · passRate ${passRate}`);
  console.log(`  拒答探针 ${hallucinationProbes} · 拒答失败 ${hallucinationFailures} · 幻觉率 ${hallucinationRate}（上限 ${maxRate}）`);

  if (TRACE_OUT) {
    fs.mkdirSync(path.dirname(TRACE_OUT), { recursive: true });
    const lines = traces.map((t) => JSON.stringify(t)).join('\n') + '\n';
    fs.writeFileSync(TRACE_OUT, lines, 'utf8');
    fs.writeFileSync(TRACE_OUT.replace(/\.jsonl$/, '.metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
    console.log(`  trace → ${path.relative(ROOT, TRACE_OUT)}（${traces.length} 行）+ metrics.json`);
  }

  if (CHECK) {
    const ok = (total - passed) === 0 && passRate >= minPass && hallucinationRate <= maxRate;
    if (!ok) {
      console.error('\n✗ 模型行为门未通过');
      if (failed.length) console.error(`  失败用例：${failed.map((f) => f.id).join('、')}`);
      process.exit(1);
    }
    console.log('✅ 模型行为门通过（与 07-zhineng 第 9/10/12 章口径一致）');
  } else if (total - passed > 0) {
    process.exitCode = 1;
  }
})().catch((e) => {
  console.error(`✗ run_evals 异常：${e.stack || e.message}`);
  process.exit(1);
});
