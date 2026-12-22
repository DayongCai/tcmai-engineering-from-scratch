/**
 * tests/test_pocket_manual.js —— 口袋书 MCP 的协议级测试
 *
 * 不走内部函数，走真实 stdio：起进程 → 发 initialize → tools/list → tools/call。
 * 为什么：内部函数测不出「换行 framing、id 回填、错误码」这些 MCP 客户端真正依赖的东西。
 */
'use strict';

const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');

const SERVER = path.resolve(__dirname, '..', 'mcp', 'pocket-manual', 'server.js');

function rpcSession() {
  const child = spawn(process.execPath, [SERVER], { stdio: ['pipe', 'pipe', 'pipe'] });
  let buf = '';
  const waiting = new Map();
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (c) => {
    buf += c;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch (e) { continue; }
      const fn = waiting.get(msg.id);
      if (fn) { waiting.delete(msg.id); fn(msg); }
    }
  });
  let seq = 0;
  const call = (method, params) => new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => reject(new Error(`超时：${method}`)), 15000);
    waiting.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  return { call, close: () => child.kill() };
}

test('口袋书 MCP：initialize / tools.list / 六件工具可用', async () => {
  const s = rpcSession();
  try {
    const init = await s.call('initialize', { protocolVersion: '2024-11-05' });
    assert.equal(init.result.serverInfo.name, 'pocket-manual');

    const list = await s.call('tools/list', {});
    const names = list.result.tools.map((t) => t.name).sort();
    assert.deepEqual(names, ['course_map', 'fang_lookup', 'manual_chapter', 'manual_search', 'symptom_triage', 'zheng_lookup']);
    for (const t of list.result.tools) {
      assert.ok(t.inputSchema && t.inputSchema.type === 'object', `${t.name} 缺 schema`);
      // 带注解 MCP：客户端靠 annotations 判断「能不能自动调、是否只读、是否幂等」
      assert.ok(t.annotations && t.annotations.title, `${t.name} 缺 annotations.title`);
      assert.equal(t.annotations.readOnlyHint, true, `${t.name} 必须声明 readOnlyHint:true（服务只读）`);
      assert.equal(t.annotations.destructiveHint, false, `${t.name} 必须声明 destructiveHint:false`);
      assert.equal(t.annotations.idempotentHint, true, `${t.name} 必须声明 idempotentHint:true`);
    }

    const search = await s.call('tools/call', { name: 'manual_search', arguments: { query: '晕针', limit: 3 } });
    const sres = JSON.parse(search.result.content[0].text);
    assert.ok(sres.total > 0, '手册检索应有命中');
    assert.ok(sres.hits[0].course && sres.hits[0].chapter > 0, '命中必须能定位到课程章');

    const chap = await s.call('tools/call', {
      name: 'manual_chapter',
      arguments: { course: '05-huli__26-huli-linchuang-lunzhuan', chapter: 1 },
    });
    const cres = JSON.parse(chap.result.content[0].text);
    assert.ok(Array.isArray(cres.H4_checklist) && cres.H4_checklist.length >= 15, '手册章应带给判断层清单');

    const z = await s.call('tools/call', { name: 'zheng_lookup', arguments: { name: '气滞血瘀' } });
    const zres = JSON.parse(z.result.content[0].text);
    assert.equal(zres.hits[0].name, '气滞血瘀证');
    assert.ok(zres.hits[0].fang.length > 0, '证候应带常用方');
    // 返回带状态码 + 来源（第 10 章「接口即约束」：{ok, data, reason, source}）
    assert.equal(zres.ok, true, '成功返回必须带 ok:true');
    assert.match(zres.source, /证候库\.json$/, '成功返回必须带 source（逐字来自哪个文件）');

    // 未收录 → ok:false + reason + hint；不许「补一个近义名」假装有（第 10 章：把缺失显式化）
    const miss = await s.call('tools/call', { name: 'zheng_lookup', arguments: { name: '并不存在的证候XYZ' } });
    const mres = JSON.parse(miss.result.content[0].text);
    assert.equal(mres.ok, false, '未收录必须回 ok:false');
    assert.match(mres.reason, /未收/, 'ok:false 必须有可读的 reason');
    assert.ok(!mres.hits || !mres.hits.length, '未收录不许返回 hit');

    const f = await s.call('tools/call', { name: 'fang_lookup', arguments: { fang: '小柴胡汤', limit: 5 } });
    const fres = JSON.parse(f.result.content[0].text);
    assert.ok(fres.total > 0 && fres.hits.length <= 5);

    const tri = await s.call('tools/call', { name: 'symptom_triage', arguments: { text: '突然晕倒不省人事' } });
    const tres = JSON.parse(tri.result.content[0].text);
    assert.ok(tres.urgent.length > 0, '危象词必须被识别');
    assert.match(tres.advice, /立即就医/);

    const bad = await s.call('tools/call', { name: 'nope', arguments: {} });
    assert.ok(bad.error, '未知工具应回 JSON-RPC 错误');
  } finally {
    s.close();
  }
});
