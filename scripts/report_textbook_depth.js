#!/usr/bin/env node
/**
 * scripts/report_textbook_depth.js —— 教材深浅体检（每学科：章 / 汉字 / 字每章 / 层 / 判断层覆盖）
 *
 * 为什么要有它：看板只有「教材过薄 81 门」一个数，看不出「薄在哪、有没有判断层、属不属于体例例外」。
 * 补教材的派单需要三件事：①每章多少字 ②这科是什么层（撰写层可直接加厚；源正文层要注入块；
 * 生成器物主得改 hand）③现有判断层覆盖了几章。这份报表就是按这三件事排的。
 *
 * 判断层按四种形态分别计数（2026-12-02 修）：注入块 `## N.x`（走 rewrite-plan 的书）/
 * 章首块与按语（外源并章书、部分撰写层）/ 自述「改写层尚未撰写」/ 无任何标记。
 * 旧口径只认 `## N.1`，会把「有判断但不是注入块」的书误算成零；同时它也会把
 * 「只导入了源文、头行明写尚未撰写」的书算成零——那不是报表错，是真缺，分开报才看得清。
 *
 * 用法：
 *   node scripts/report_textbook_depth.js                 # 全部学科，按字/章升序
 *   node scripts/report_textbook_depth.js --dept=08-wuguan
 *   node scripts/report_textbook_depth.js --thin=8000     # 只列 < 阈值（默认 8000）
 *   node scripts/report_textbook_depth.js --json
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || `--${k}=${d}`).split('=').slice(1).join('=');
const dept = arg('dept', '');
const THIN = Number(arg('thin', '8000'));
const asJson = process.argv.includes('--json');

const GENS = (() => {
  const p = path.join(ROOT, 'data', 'textbook-generators.json');
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).subjects || {} : {};
})();
const CJK = /[\u4e00-\u9fa5]/g;

// 判断层的三种形态（缺一种就报错的老口径会把「有判断但不是 N 块」误判成零）
//   block  —— 注入块 `## N.1 … N.5`（中医诊断学、中药学这类走 make_rewrite_skeleton → apply_rewrite_block）
//   inline —— 章首块 `> **本章要回答的问题**` / `> **依据**`，或本章内 `**按语** / **辨析** / **判据**`（外源并章书、部分撰写层）
//   （`**注释** / **方解** / **词解**` 不计 inline：那多半是源书自带的注，不是本库判断）
const P_BLOCK = /^##\s+N\.\d/m;
const P_INLINE = /^>\s*\*\*(本章要回答的问题|本章问题|判断层|依据|一句话|判据)\*\*|^\s*\*\*(按语|辨析|判据)\*\*/m;
const P_DECLARED = /改写层[^。]{0,40}尚未撰写|尚未撰写[^。]{0,20}改写层/;

const rows = [];
const base = path.join(ROOT, 'departments');
for (const d of fs.readdirSync(base).sort()) {
  if (dept && d !== dept) continue;
  const dp = path.join(base, d);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const s of fs.readdirSync(dp).sort()) {
    const sp = path.join(dp, s);
    if (!fs.statSync(sp).isDirectory()) continue;
    const metaP = path.join(sp, 'meta.json');
    if (!fs.existsSync(metaP)) continue;
    const meta = JSON.parse(fs.readFileSync(metaP, 'utf8'));
    const tb = meta.textbook || {};
    const dir = path.join(ROOT, 'textbooks', d, s);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => /^\d+-第\d+章-.*\.md$/.test(f));
    if (!files.length) continue;
    let hanzi = 0;
    let judged = 0;
    let inline = 0;
    let declared = 0;
    let mins = Infinity;
    for (const f of files) {
      const t = fs.readFileSync(path.join(dir, f), 'utf8');
      const hz = (t.match(CJK) || []).length;
      hanzi += hz;
      mins = Math.min(mins, hz);
      if (P_BLOCK.test(t)) judged += 1;
      else if (P_INLINE.test(t)) inline += 1;
      else if (P_DECLARED.test(t.slice(0, 900))) declared += 1;
    }
    const gen = GENS[s];
    rows.push({
      key: `${d}/${s}`,
      title: meta.title,
      chapters: files.length,
      hanzi,
      per: Math.round(hanzi / files.length),
      min: mins,
      layer: tb.layer || (gen ? 'generator' : 'hand'),
      origin: tb.origin || '',
      judged,
      judgedPct: Math.round((judged / files.length) * 100),
      inline,
      declared,
      missing: files.length - judged - inline - declared,
      generator: gen ? (gen.rewriteBlocks === false ? 'gen:no-block' : 'gen:block') : '',
    });
  }
}
rows.sort((a, b) => a.per - b.per);

if (asJson) {
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
}

const thin = rows.filter((r) => r.per < THIN);
const handbook = thin.filter((r) => r.layer === 'handbook');
const real = thin.filter((r) => r.layer !== 'handbook');
const totalHz = rows.reduce((n, r) => n + r.hanzi, 0);
const totalCh = rows.reduce((n, r) => n + r.chapters, 0);

console.log(`\n教材深浅体检 · 学科 ${rows.length} · 章 ${totalCh} · 汉字 ${totalHz.toLocaleString()} · 均 ${Math.round(totalHz / totalCh)} 字/章`);
console.log(`薄章（<${THIN} 字/章）：${thin.length} 门，其中体例例外（handbook 结课/轮转/实践）${handbook.length} 门，正文类 ${real.length} 门\n`);
const head = ['字/章', '章', '汉字', '层', '判断层', '学科'];
const widths = [6, 4, 9, 20, 14];
console.log(head.map((h, i) => (i === 5 ? h : i < 3 ? h.padStart(widths[i]) : h.padEnd(widths[i]))).join(' '));
// 判断层列：`block/inline/declared/missing`，即 注入块章 / 章首块章 / 自述未撰写章 / 无标记章
const judgeCell = (r) => `${r.judged}/${r.inline}/${r.declared}/${r.missing}`.padEnd(14);
for (const r of real) {
  console.log([
    String(r.per).padStart(6),
    String(r.chapters).padStart(4),
    r.hanzi.toLocaleString().padStart(9),
    (r.layer + (r.generator ? `(${r.generator.replace('gen:', '')})` : '')).padEnd(20),
    judgeCell(r),
    r.key,
    r.title,
  ].join(' '));
}
console.log(`\n体例例外（handbook，按规则不计入补写）：${handbook.length} 门`);
console.log(handbook.map((r) => `${r.key}(${r.per})`).join(' · '));

const sum = (f) => rows.reduce((n, r) => n + f(r), 0);
const noJudge = rows.filter((r) => r.judged === 0 && r.inline === 0);
const miss = rows.filter((r) => r.missing > 0 && r.layer !== 'handbook');
console.log(`\n判断层分布（按章）：注入块 ## N.x ${sum((r) => r.judged)} 章 · `
  + `章首块/按语 ${sum((r) => r.inline)} 章 · 自述「改写层尚未撰写」 ${sum((r) => r.declared)} 章 · `
  + `无任何标记 ${sum((r) => r.missing)} 章`);
console.log(`真缺判断层（既无注入块、也无章首块）：${noJudge.length} 门 / ${sum((r) => (r.judged + r.inline ? 0 : r.chapters))} 章`
  + `（其中自述「尚未撰写」 ${noJudge.filter((r) => r.declared > 0).length} 门、静默缺失 ${noJudge.filter((r) => r.declared === 0).length} 门）`);
if (miss.length) {
  console.log(`\n有章缺判断层但未自述（需人工确认是体例例外还是漏写）：`);
  for (const r of miss.slice(0, 20)) {
    console.log(`  ${r.key} 缺 ${r.missing}/${r.chapters} 章 · 层 ${r.layer} · ${r.per} 字/章`);
  }
  if (miss.length > 20) console.log(`  …另有 ${miss.length - 20} 门`);
}
