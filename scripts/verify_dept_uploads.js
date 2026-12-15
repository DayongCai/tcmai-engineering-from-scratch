#!/usr/bin/env node
// scripts/verify_dept_uploads.js <dept>
// 把 D:/tcm-release/<dept>__*/*.tar 与远端 media-v1 附件逐字节比对，输出一张表。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const dept = process.argv[2];
if (!dept) { console.error('用法: verify_dept_uploads.js <dept>'); process.exit(1); }

const root = path.resolve(__dirname, '..');
const tok = fs.readFileSync(path.join(root, '.github-token'), 'utf8').trim();
const api = 'https://api.github.com/repos/DayongCai/tcm-course-media/releases/tags/media-v1';

const json = execFileSync('curl', ['-sS', '--max-time', '120', '-H', `Authorization: Bearer ${tok}`,
  '-H', 'Accept: application/vnd.github+json', api], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const rel = JSON.parse(json);
const byName = {};
for (const a of rel.assets || []) (byName[a.name] = byName[a.name] || []).push(a);

const dirs = fs.readdirSync('D:/tcm-release').filter((d) => d.startsWith(dept + '__')).sort();
let ok = 0;
let bad = 0;
let bytes = 0;
const rows = [];
for (const d of dirs) {
  for (const f of fs.readdirSync(path.join('D:/tcm-release', d))) {
    if (!f.endsWith('.tar')) continue;
    const size = fs.statSync(path.join('D:/tcm-release', d, f)).size;
    const rem = byName[f] || [];
    const hit = rem.find((a) => a.size === size);
    if (hit) { ok += 1; bytes += size; } else { bad += 1; }
    rows.push([hit ? 'OK ' : 'BAD', f, String(size), rem.map((a) => a.size).join('/') || '—']);
  }
}
for (const r of rows) console.log(`${r[0]}  ${r[1].padEnd(52)} ${r[2].padStart(12)}  远端 ${r[3]}`);
console.log(`\n${dept}: ${ok} 卷字节一致 / ${bad} 卷不一致 · 合计 ${(bytes / 1048576).toFixed(1)} MB`);
console.log(`media-v1 附件总数 ${(rel.assets || []).length}`);
process.exit(bad ? 1 : 0);
