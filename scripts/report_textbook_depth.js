#!/usr/bin/env node
/**
 * scripts/report_textbook_depth.js —— 教材深浅体检（每学科：章 / 汉字 / 字每章 / 层 / 判断层覆盖）
 *
 * 为什么要有它：看板只有「教材过薄 81 门」一个数，看不出「薄在哪、有没有判断层、属不属于体例例外」。
 * 补教材的派单需要三件事：①每章多少字 ②这科是什么层（撰写层可直接加厚；源正文层要注入块；
 * 生成器物主得改 hand）③现有判断层覆盖了几章。这份报表就是按这三件事排的。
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
    let mins = Infinity;
    for (const f of files) {
      const t = fs.readFileSync(path.join(dir, f), 'utf8');
      const hz = (t.match(CJK) || []).length;
      hanzi += hz;
      mins = Math.min(mins, hz);
      if (/^## N\.1/m.test(t)) judged += 1;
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
console.log(head.map((h, i) => (i === 0 ? h.padStart(6) : i === 1 ? h.padStart(4) : i === 2 ? h.padStart(9) : h.padEnd(14))).join(' '));
for (const r of real) {
  console.log([
    String(r.per).padStart(6),
    String(r.chapters).padStart(4),
    r.hanzi.toLocaleString().padStart(9),
    (r.layer + (r.generator ? `(${r.generator.replace('gen:', '')})` : '')).padEnd(14),
    `${r.judged}/${r.chapters}`.padEnd(8),
    r.key,
    r.title,
  ].join(' '));
}
console.log(`\n体例例外（handbook，按规则不计入补写）：${handbook.length} 门`);
console.log(handbook.map((r) => `${r.key}(${r.per})`).join(' · '));
const noJudge = rows.filter((r) => r.judged === 0);
console.log(`\n零判断层学科：${noJudge.length} 门（其中正文类 ${noJudge.filter((r) => r.layer !== 'handbook').length} 门）`);
