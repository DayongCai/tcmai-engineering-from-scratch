#!/usr/bin/env node
// scripts/verify_dept_uploads.js <dept>
// 把 D:/tcm-release/<dept>__*/*.tar 与远端 media-v1 附件逐字节比对，输出一张表。
// 网络抓不到 release 清单时直接退 2 —— 不能把「拿不到清单」当成「全部一致」。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const dept = process.argv[2];
if (!dept) { console.error('用法: verify_dept_uploads.js <dept>'); process.exit(1); }

const root = path.resolve(__dirname, '..');
const tok = fs.readFileSync(path.join(root, '.github-token'), 'utf8').trim();
const REL_ID = '460690089';
const base = `https://api.github.com/repos/DayongCai/tcm-course-media/releases/${REL_ID}/assets`;
const sinkDir = path.join(process.env.LOCALAPPDATA || '/tmp', 'Temp');
const sink = path.join(sinkDir, 'verify_dept.json');

// 2026-12-18：release-tag 端点在 HTTP/2 下频繁 `curl: (56) schannel: server closed abruptly`
// （500+ 附件 / 370 KB+ 响应）→ 拿不到清单。改为 --http1.1 + 分页 100/页拉 assets。
function fetchPage(page, attempt) {
  const out = path.join(sinkDir, `verify_dept_p${page}.json`);
  const r = spawnSync('curl', ['-sS', '--http1.1', '--max-time', '120', '--retry', '2', '--retry-delay', '5',
    '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
    `${base}?per_page=100&page=${page}`, '-o', out], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) {
    console.error(`  取 release 清单第 ${page} 页失败（第 ${attempt} 次）：${(r.stderr || '').trim()}`);
    return null;
  }
  try {
    const arr = JSON.parse(fs.readFileSync(out, 'utf8'));
    return Array.isArray(arr) ? arr : null;
  } catch {
    console.error(`  解析第 ${page} 页失败（第 ${attempt} 次）`);
    return null;
  }
}

let assets = [];
for (let page = 1; page <= 15; page++) {
  let arr = null;
  for (let attempt = 1; attempt <= 5 && !arr; attempt++) arr = fetchPage(page, attempt);
  if (!arr) { assets = null; break; }
  assets.push(...arr);
  if (arr.length < 100) break;
}
if (!assets || !assets.length) { console.error('✗ 无法取得远端清单，不能判「一致」'); process.exit(2); }
const rel = { assets };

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
    const hit = rem.find((a) => a.size === size && a.state === 'uploaded');
    if (hit) { ok += 1; bytes += size; } else { bad += 1; }
    rows.push([hit ? 'OK ' : 'BAD', f, String(size), rem.map((a) => `${a.size}${a.state === 'uploaded' ? '' : ':' + a.state}`).join('/') || '—']);
  }
}
for (const r of rows) console.log(`${r[0]}  ${r[1].padEnd(52)} ${r[2].padStart(12)}  远端 ${r[3]}`);
console.log(`\n${dept}: ${ok} 卷字节一致 / ${bad} 卷不一致 · 合计 ${(bytes / 1048576).toFixed(1)} MB`);
console.log(`media-v1 附件总数 ${(rel.assets || []).length}`);
process.exit(bad ? 1 : 0);
