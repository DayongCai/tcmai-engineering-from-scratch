#!/usr/bin/env node
/**
 * mcp/pocket-manual/server.js —— 「口袋书」MCP 服务（零依赖，stdio JSON-RPC 2.0）
 *
 * 为什么有这个：18 门实践课的手册（handbook-v2）与证候词典已经写好，但只在网页里躺着。
 * 学生在科室里要的是「问一句就出答案」——不是翻目录。MCP 是把仓库变成随身工具的最小接口：
 * 任何支持 MCP 的客户端（Claude Desktop / Cursor / Hermes）挂上，就多了一个懂本仓的助手。
 *
 * 六件工具，全部只读、全部逐字取自仓内数据，不做推断、不生成新知识：
 *   manual_search    手册检索（18 门 130 章的 H.1–H.7）
 *   manual_chapter   取整章手册
 *   course_map       某门课的章清单（含手册是否有判断层）
 *   zheng_lookup     证候 → 门类证候 / 常见病 / 常用方 / 所属课程
 *   fang_lookup      方名 → 所主证候（反查，最多 20 条）
 *   symptom_triage   口语主诉 → 危象分流 + 别名归一（安全优先，宁可误报）
 *
 * 用法：
 *   node mcp/pocket-manual/server.js            # stdio 服务
 *   node mcp/pocket-manual/server.js --selftest # 自检（CI 用，不起服务）
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const HB_DIR = path.join(ROOT, 'data', 'handbook');
const CD_DIR = path.join(ROOT, 'standards', 'zhenghou-cidian');
const ZHENG_LIB = path.join(ROOT, 'standards', 'zhenghou', '证候库.json');

const readJson = (p, fallback) => {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fallback; }
};
const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (Array.isArray(v) ? v.map((x) => (Array.isArray(x) ? x.join('；') : String(x))).join(' ') : String(v || ''));

// ── 数据装载（启动一次，之后只读） ─────────────────────────────
function loadManuals() {
  const out = [];
  if (!fs.existsSync(HB_DIR)) return out;
  for (const f of fs.readdirSync(HB_DIR).filter((x) => x.endsWith('.json'))) {
    const j = readJson(path.join(HB_DIR, f), null);
    if (!j) continue;
    const [dept, subject] = f.replace(/\.json$/, '').split('__');
    for (const c of arr(j.chapters)) {
      out.push({
        key: j.key || f, dept, subject, n: c.n, slug: c.slug, title: c.title,
        problem: c.problem, goal: arr(c.goal), steps: arr(c.steps), checklist: arr(c.checklist),
        template: c.template || {}, failure: arr(c.failure), assessment: arr(c.assessment),
      });
    }
  }
  return out;
}

const MANUALS = loadManuals();
const ZHENG = readJson(ZHENG_LIB, { zheng: [] }).zheng || [];
const FANG_IDX = readJson(path.join(CD_DIR, '方症索引.json'), { 条目: [] }).条目 || [];
const ALIAS = readJson(path.join(CD_DIR, '口语别名.json'), { 别名: {}, 危象: {} });

// ── 工具实现 ────────────────────────────────────────────────
function manualSearch({ query, course, limit = 5 }) {
  const q = String(query || '').trim();
  if (!q) return { error: 'query 不能为空' };
  const terms = q.split(/\s+/).filter(Boolean);
  const pool = course ? MANUALS.filter((m) => m.key.includes(course) || m.subject.includes(course)) : MANUALS;
  // 分场加权 + IDF：标题命中远比正文命中更说明问题；像「处理」这种满书都有的词，
  // 不加 IDF 会把结果整章带偏（实测「晕针 处理」原本排第一的是中药毕设的实验章）。
  const count = (hay, t) => hay.split(t).length - 1;
  const df = {};
  for (const t of terms) df[t] = MANUALS.filter((m) => (m.title + ' ' + (m.problem || '') + ' ' + m.steps.join(' ') + ' ' + m.checklist.join(' ')).includes(t)).length;
  const idf = (t) => Math.log((MANUALS.length + 1) / (df[t] + 0.5));
  const scored = pool.map((m) => {
    const fields = [[m.title, 6], [String(m.problem || ''), 3], [m.goal.join(' '), 2],
      [m.steps.join(' '), 1.5], [m.checklist.join(' '), 1],
      [m.failure.map((f) => arr(f).join(' ')).join(' '), 1], [m.assessment.join(' '), 1]];
    let score = 0;
    for (const t of terms) {
      const w = idf(t);
      if (w < 0.35) continue; // 过半章节都含的词，不参与打分
      for (const [txt2, fw] of fields) score += count(txt2, t) * fw * w;
    }
    return { m, score, hay: fields[0][0] + ' ' + fields[1][0] + ' ' + fields[3][0] };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, Math.min(Number(limit) || 5, 20));
  return {
    query: q, total: scored.length, unit: '章（手册）',
    hits: scored.map(({ m, score, hay }) => {
      const i = hay.indexOf(terms[0]);
      const at = i >= 0 ? i : 0;
      return {
        course: m.key, chapter: m.n, title: m.title, slug: m.slug, score,
        snippet: hay.slice(Math.max(0, at - 60), at + 180).trim(),
      };
    }),
  };
}

function manualChapter({ course, chapter }) {
  const key = String(course || '').replace(/__/g, '/');
  const n = Number(chapter);
  const m = MANUALS.find((x) => (x.key === key || x.key.includes(key) || x.subject.includes(key)) && Number(x.n) === n);
  if (!m) return { error: `未找到 ${key} 第 ${chapter} 章` };
  return {
    course: m.key, chapter: m.n, title: m.title, slug: m.slug,
    H1_problem: m.problem, H2_goal: m.goal, H3_steps: m.steps, H4_checklist: m.checklist,
    H5_template: m.template, H6_failure: m.failure, H7_assessment: m.assessment,
  };
}

function courseMap({ course }) {
  const key = String(course || '').replace(/__/g, '/');
  const hits = MANUALS.filter((m) => m.key === key || m.key.includes(key) || m.subject.includes(key));
  if (!hits.length) return { error: `未找到课程 ${key}` };
  return {
    course: hits[0].key,
    chapters: hits.map((m) => ({ n: m.n, title: m.title, slug: m.slug, judgment: !!m.problem })),
  };
}

function zhengLookup({ name }) {
  const q = String(name || '').trim();
  if (!q) return { error: 'name 不能为空' };
  const exact = ZHENG.filter((z) => z.name === q);
  const part = ZHENG.filter((z) => z.name.includes(q) || (z.aliases || []).includes(q));
  const hits = (exact.length ? exact : part).slice(0, 5);
  if (!hits.length) return { error: `证候库未收「${q}」（共 ${ZHENG.length} 证）` };
  return {
    query: q,
    hits: hits.map((z) => ({
      name: z.name, family: z.family, courses: z.courses, diseases: z.diseases,
      fang: arr(z.fang), chapters: z.chapters,
    })),
  };
}

function fangLookup({ fang, limit = 20 }) {
  const q = String(fang || '').trim();
  if (!q) return { error: 'fang 不能为空' };
  const hits = FANG_IDX.filter((e) => String(e['方名'] || '').includes(q));
  return {
    query: q, total: hits.length,
    hits: hits.slice(0, Math.min(Number(limit) || 20, 50)).map((e) => ({
      code: e.code, hou: e.name, fang: e['方名'], multi: !!e['一方多方'], printed: e.printed,
    })),
  };
}

function symptomTriage({ text: t }) {
  const s = String(t || '');
  const urgent = [];
  for (const [k, v] of Object.entries(ALIAS.危象 || {})) if (s.includes(k)) urgent.push({ 说: k, 判: v });
  const norm = [];
  for (const [k, v] of Object.entries(ALIAS.别名 || {})) if (s.includes(k)) norm.push({ 说: k, 归一: v });
  return {
    input: s,
    urgent: urgent.length ? urgent : [],
    advice: urgent.length ? '命中危象词：先按「立即就医」分流，不进入辨证计分' : '未见危象词；可继续收集位/性证据',
    normalized: norm.slice(0, 30),
    note: '危象表只做安全分流，不参与辨证；宁可误报',
  };
}

// 每个工具的数据来源（逐字取自仓内文件；见 README「边界」）
const SOURCE_OF = {
  manual_search: 'data/handbook/*.json',
  manual_chapter: 'data/handbook/*.json',
  course_map: 'data/handbook/*.json',
  zheng_lookup: 'standards/zhenghou/证候库.json',
  fang_lookup: 'standards/zhenghou-cidian/方症索引.json',
  symptom_triage: 'standards/zhenghou-cidian/口语别名.json',
};

const TOOLS = [
  { name: 'manual_search', description: '检索 18 门实践课手册（handbook-v2，130 章）。返回章定位与片段。',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, course: { type: 'string' }, limit: { type: 'number' } }, required: ['query'] },
    annotations: { title: '手册检索', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: manualSearch },
  { name: 'manual_chapter', description: '取某一章手册全文（H.1–H.7）。',
    inputSchema: { type: 'object', properties: { course: { type: 'string' }, chapter: { type: 'number' } }, required: ['course', 'chapter'] },
    annotations: { title: '取整章手册', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: manualChapter },
  { name: 'course_map', description: '某门实践课的章清单（含是否有判断层）。',
    inputSchema: { type: 'object', properties: { course: { type: 'string' } }, required: ['course'] },
    annotations: { title: '课程章清单', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: courseMap },
  { name: 'zheng_lookup', description: '证候 → 门类/常见病/常用方（取自 standards/zhenghou/证候库.json，132 证）。',
    inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'] },
    annotations: { title: '证候反查', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: zhengLookup },
  { name: 'fang_lookup', description: '方名 → 所主证候（方症索引 1,860 条反查）。',
    inputSchema: { type: 'object', properties: { fang: { type: 'string' }, limit: { type: 'number' } }, required: ['fang'] },
    annotations: { title: '方名反查证候', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: fangLookup },
  { name: 'symptom_triage', description: '口语主诉 → 危象分流 + 别名归一（安全优先）。',
    inputSchema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] },
    annotations: { title: '主诉安全分流', readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: symptomTriage },
];

// ── JSON-RPC ───────────────────────────────────────────────
function handle(req) {
  const { id, method, params } = req || {};
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  const err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (method === 'initialize') {
    return ok({
      protocolVersion: (params && params.protocolVersion) || '2024-11-05',
      capabilities: { tools: {} },
      serverInfo: { name: 'pocket-manual', version: '1.0.0' },
    });
  }
  if (method === 'notifications/initialized') return null;
  if (method === 'tools/list') {
    return ok({ tools: TOOLS.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations })) });
  }
  if (method === 'tools/call') {
    const name = params && params.name;
    const tool = TOOLS.find((t) => t.name === name);
    if (!tool) return err(-32602, `未知工具 ${name}`);
    let out;
    try { out = tool.run(params.arguments || {}); } catch (e) { return err(-32603, String(e && e.message)); }
    // 返回带状态码（《07-zhineng · 10-llm-yu-zhongyi-zhinengti》第 10 章「接口即约束」）：
    //   { ok, source, ... }；失败也带 ok:false + reason + 可读的 hint，模型能看懂怎么改参数。
    //   同时保留原字段（hits / error …）不破现有调用方。
    if (out && typeof out === 'object' && !Array.isArray(out)) {
      out = out.error
        ? { ok: false, reason: out.error, hint: '检查参数是否来自仓内枚举（证候名/课 key/章号）；未收录就是未收录，不要补一个近义名再试', ...out }
        : { ok: true, source: SOURCE_OF[name], ...out };
    } else {
      out = { ok: true, source: SOURCE_OF[name], data: out };
    }
    return ok({ content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] });
  }
  if (method === 'ping') return ok({});
  return err(-32601, `未实现的方法 ${method}`);
}

function main() {
  if (process.argv.includes('--selftest')) {
    const cases = [
      ['manual_search', { query: '晕针 处理', limit: 2 }],
      ['manual_chapter', { course: '05-huli__26-huli-linchuang-lunzhuan', chapter: 1 }],
      ['course_map', { course: '09-jichu__17' }],
      ['zheng_lookup', { name: '气滞血瘀' }],
      ['fang_lookup', { fang: '小柴胡汤', limit: 3 }],
      ['symptom_triage', { text: '病人怕冷、没汗，突然晕倒不省人事' }],
    ];
    let fail = 0;
    for (const [name, args] of cases) {
      const tool = TOOLS.find((t) => t.name === name);
      const out = tool.run(args);
      const bad = !out || out.error || (Array.isArray(out.hits) && !out.hits.length);
      if (bad) fail += 1;
      console.log(`${bad ? '✗' : '✓'} ${name} → ${JSON.stringify(out).slice(0, 150)}`);
    }
    console.log(`\n口袋书 MCP 自检：${cases.length - fail}/${cases.length} 通过 · 手册 ${MANUALS.length} 章 · 证候 ${ZHENG.length} · 方症 ${FANG_IDX.length}`);
    process.exit(fail ? 1 : 0);
  }

  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buf += chunk;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      let req;
      try { req = JSON.parse(line); } catch (e) { continue; }
      const res = handle(req);
      if (res) process.stdout.write(JSON.stringify(res) + '\n');
    }
  });
}

main();
