#!/usr/bin/env node
// scripts/rel_assets.js [outfile=scratch/.rel_assets.json]
//
// 拉 media-v1 的全量附件清单，写成 { name: [{id,size,digest,state}] } 的 JSON。
//
// 为什么不用 /releases/tags/media-v1：2026-12-18 实测该端点在 HTTP/2 下反复
// `curl: (56) schannel: server closed abruptly`（附件 500+ / 响应 370 KB+），
// 抓不到清单的直接后果是「旧同名附件删不掉 → 重传 422 already_exists」。
// 改成 --http1.1 + 分页 /releases/<id>/assets?per_page=100&page=N，每页 5 次重试。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const REL_ID = '460690089';
const base = `https://api.github.com/repos/DayongCai/tcm-course-media/releases/${REL_ID}/assets`;
const outFile = process.argv[2] || path.join('scratch', '.rel_assets.json');
const root = path.resolve(__dirname, '..');
const tok = fs.readFileSync(path.join(root, '.github-token'), 'utf8').trim();
const tmpDir = path.join(process.env.LOCALAPPDATA || '/tmp', 'Temp');
fs.mkdirSync(tmpDir, { recursive: true });

function fetchPage(page) {
  const out = path.join(tmpDir, `rel_assets_p${page}.json`);
  for (let attempt = 1; attempt <= 5; attempt++) {
    const r = spawnSync('curl', ['-sS', '--http1.1', '--max-time', '120', '--retry', '2', '--retry-delay', '5',
      '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
      `${base}?per_page=100&page=${page}`, '-o', out], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`  第 ${page} 页失败（第 ${attempt} 次）：${(r.stderr || '').trim()}`);
      continue;
    }
    try {
      const arr = JSON.parse(fs.readFileSync(out, 'utf8'));
      if (Array.isArray(arr)) return arr;
    } catch { /* 截断的 JSON，重试 */ }
  }
  return null;
}

const all = [];
for (let page = 1; page <= 15; page++) {
  const arr = fetchPage(page);
  if (!arr) { console.error('✗ 拉取附件清单失败'); process.exit(2); }
  all.push(...arr);
  if (arr.length < 100) break;
}

const map = {};
for (const a of all) (map[a.name] = map[a.name] || []).push({ id: a.id, size: a.size, digest: a.digest || '', state: a.state || '' });
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(map));
console.log(`附件 ${all.length} → ${outFile}`);
