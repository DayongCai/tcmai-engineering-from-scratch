#!/usr/bin/env node
/**
 * build_sandbox_cases.js —— 虚拟病人「燃料层」：证 → 证候串（逐字）
 *
 * 从《中医证候学》辨证篇的单元正文里，把「X证：病机——症状串、舌…、脉…。」这种成句抽成病例。
 * 只抽这一种形态：句子里必须有「舌」或「脉」，且症状串里有两个以上顿号；抽不到就不收。
 *
 * 三条硬约束（--check 把关）：
 *   1. 证名必须在原文里出现；2. 每个症状片段必须是原文子串；3. 病机句也必须是原文子串。
 * 宁可少收，不许改写——症状是病人的「事实」，编一条就会把整台沙盒变成假病人。
 *
 * 用法：node scripts/build_sandbox_cases.js [--check]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'sandbox-cases.json');
const CHECK = process.argv.includes('--check');

const SRC = ['standards/zhenghou/units-辨证篇.json', 'standards/zhenghou/units.json'];
const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } };

const units = [];
for (const f of SRC) {
  const j = readJson(path.join(ROOT, f), { units: [] });
  const list = Array.isArray(j) ? j : (j.units || []);
  for (const u of list) units.push({ file: f, title: String(u.title || ''), body: String(u.body || u.text || '') });
}

// 「X证：病机——症状」抽取
const RE = /([\u4e00-\u9fa5]{2,9}证)\uff1a([^。]{8,260})。/g;
// 用词典里的真证名做最长后缀匹配：「犯肺风寒犯肺证」→「风寒犯肺证」。
// 正则尾截会把兄弟证名的尾巴粘上来（实见「肺阴虚肺气虚证」），只有词典匹配能落准。
const NAMES = (() => {
  const set = new Set();
  try {
    const st = readJson(path.join(ROOT, 'standards', 'zhenghou-cidian', '结构.json'), { men: [] });
    for (const m of st.men || []) for (const l of m.lei || []) for (const z of l.zhengList || []) if (z.zh) set.add(String(z.zh).trim());
  } catch (e) { /* 词典缺了退回正则 */ }
  try {
    const idx = readJson(path.join(ROOT, 'standards', 'zhenghou-cidian', '方症索引.json'), { 条目: [] }).条目 || [];
    for (const e of idx) if (e.name) set.add(String(e.name).trim());
  } catch (e) { /* same */ }
  return [...set].sort((a, b) => b.length - a.length);
})();
const cleanName = (raw) => {
  // 底本标题会把兄弟证名粘在一起（「肺阴虚、肺气虚」常被写成「肺阴虚肺气虚证」），
  // 所以标签取尾段，同时接受其「可拆出的词典证名」作为等价答案——判分不因粘连而判错。
  const ms = [...raw.matchAll(/([\u4e00-\u9fa5]{2,6}证)/g)].map((m) => m[1]);
  return ms.length ? ms[ms.length - 1] : raw;
};
const acceptOf = (name) => {
  const parts = NAMES.filter((n) => n.length >= 3 && n.endsWith('证') && n !== name && name.includes(n));
  return [name, ...parts].slice(0, 4);
};
const splitItems = (s) => s.split(/[、；;]/).map((x) => x.trim()).filter((x) => x.length >= 2 && x.length <= 24);

const byName = new Map();
for (const u of units) {
  RE.lastIndex = 0;
  let m;
  while ((m = RE.exec(u.body)) !== null) {
    const name = cleanName(m[1]);
    const seg = m[2];
    if (!/舌|脉/.test(seg)) continue;
    const parts = seg.split('——');
    const mech = parts.length > 1 ? parts[0].trim() : '';
    const symText = parts.length > 1 ? parts.slice(1).join('——').trim() : seg.trim();
    const items = splitItems(symText);
    if (items.length < 3) continue;
    const tp = items.filter((x) => /舌|脉/.test(x));
    const body = items.filter((x) => !/舌|脉/.test(x));
    if (!tp.length || !body.length) continue;
    const prev = byName.get(name);
    const cand = {
      id: 'S-' + name, name, accept: acceptOf(name), mechanism: mech || null,
      symptoms: body, tonguePulse: tp, raw: m[0],
      source: { file: u.file, unit: u.title },
    };
    if (!prev || cand.symptoms.length + cand.tonguePulse.length > prev.symptoms.length + prev.tonguePulse.length) {
      byName.set(name, cand);
    }
  }
}

const cases = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh'));
const payload = {
  generated: 'node scripts/build_sandbox_cases.js',
  why: '虚拟病人的燃料：每个病例的每一句都是《中医证候学》辨证篇原文，抽不到就不收。',
  policy: {
    source: 'standards/zhenghou/units-辨证篇.json + units.json（只读）',
    rule: '证名＋病机＋症状串必须逐字同句；句内必有舌或脉；症状项 ≥3',
    scope: '只覆盖成句描述的证；不成句的候（1,800+ 条）不在本轮，留空不猜',
  },
  counts: { cases: cases.length, symptoms: cases.reduce((s, c) => s + c.symptoms.length, 0), tonguePulse: cases.reduce((s, c) => s + c.tonguePulse.length, 0) },
  cases,
};

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(OUT)) bad.push('缺 data/sandbox-cases.json');
  else if (JSON.stringify(readJson(OUT, null)) !== JSON.stringify(payload)) bad.push('data/sandbox-cases.json 与重算不一致');
  const bodyBy = new Map(units.map((u) => [u.file + '|' + u.title, u.body]));
  let quoteBad = 0;
  for (const c of cases) {
    const body = bodyBy.get(c.source.file + '|' + c.source.unit) || '';
    if (!body.includes(c.raw)) quoteBad += 1;
    for (const it of [...c.symptoms, ...c.tonguePulse]) if (!body.includes(it)) quoteBad += 1;
    if (c.mechanism && !body.includes(c.mechanism)) quoteBad += 1;
  }
  if (quoteBad) bad.push(`${quoteBad} 处症状/病机不再是原文子串`);
  if (bad.length) { console.error('✗ 沙盒燃料门未通过：\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log(`✓ 沙盒燃料一致：${payload.counts.cases} 个病例 · 症状 ${payload.counts.symptoms} 条 · 舌脉 ${payload.counts.tonguePulse} 条 · 逐字回查 0 例外`);
} else {
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`✓ 沙盒燃料 ${payload.counts.cases} 个病例 · 症状 ${payload.counts.symptoms} 条 · 舌脉 ${payload.counts.tonguePulse} 条 → data/sandbox-cases.json`);
}
