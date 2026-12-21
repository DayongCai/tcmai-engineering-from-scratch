#!/usr/bin/env node
// scripts/verify_dept_uploads.js <dept> | --all
// 把 D:/tcm-release/<dept>__*/*.tar 与远端 media-v1 附件逐卷比对（size + sha256 digest + state）。
// 远程抓不到 release 清单时直接退 2 —— 不能把「拿不到清单」当成「全部一致」。
//
// 2026-12-21：加 --all（189 门 / 193 卷一次过账）+ 比 sha256（远端 asset 的 digest 是 sha256:…，
// 本地取自各门 parts.json；不再只比 size）。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const arg = process.argv[2];
if (!arg) {
  console.error('用法: verify_dept_uploads.js <dept> | --all');
  process.exit(1);
}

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

const RELEASE_ROOT = process.env.RELEASE_ROOT || 'D:/tcm-release';
const dirs = fs.readdirSync(RELEASE_ROOT)
  .filter((d) => (arg === '--all' ? d.includes('__') : d.startsWith(arg + '__')))
  .sort();

let ok = 0;
let bad = 0;
let bytes = 0;
let shaChecked = 0;
const badRows = [];
const okRows = [];
let lastDept = null;
let deptOk = 0;
let deptBad = 0;
let deptBytes = 0;

function flushDept(dept) {
  if (!dept) return;
  if (arg !== '--all') return;
  console.log(`  ${dept}: ${deptOk} 卷一致 / ${deptBad} 卷不一致 · ${(deptBytes / 1048576).toFixed(1)} MB`);
}

for (const d of dirs) {
  const dept = d.split('__')[0];
  if (dept !== lastDept) {
    flushDept(lastDept);
    lastDept = dept;
    deptOk = 0; deptBad = 0; deptBytes = 0;
  }
  // 本地 parts.json 里有每卷 sha256（pack_release 生成），和远端 digest 对账不必重算 79 GB
  let parts = null;
  try { parts = JSON.parse(fs.readFileSync(path.join(RELEASE_ROOT, d, 'parts.json'), 'utf8')); } catch { parts = null; }
  const localSha = {};
  for (const p of (parts && parts.parts) || []) localSha[p.file] = p.sha256;

  for (const f of fs.readdirSync(path.join(RELEASE_ROOT, d))) {
    if (!f.endsWith('.tar')) continue;
    const size = fs.statSync(path.join(RELEASE_ROOT, d, f)).size;
    const rem = byName[f] || [];
    const hit = rem.find((a) => a.size === size && a.state === 'uploaded');
    if (!hit) {
      bad += 1; deptBad += 1;
      badRows.push(['BAD', f, String(size), rem.map((a) => `${a.size}${a.state === 'uploaded' ? '' : ':' + a.state}`).join('/') || '—']);
      continue;
    }
    const rsha = String(hit.digest || '').replace(/^sha256:/, '');
    const lsha = localSha[f] || null;
    let shaVerdict = 'n/a';
    if (rsha && lsha) {
      shaVerdict = rsha === lsha ? 'sha-ok' : 'SHA-MISMATCH';
      shaChecked += 1;
    } else if (rsha && !lsha) {
      shaVerdict = 'no-local-sha';
    }
    if (shaVerdict === 'SHA-MISMATCH') {
      bad += 1; deptBad += 1;
      badRows.push(['SHA', f, String(size), `远端 ${rsha.slice(0, 12)}… ≠ 本地 ${String(lsha).slice(0, 12)}…`]);
      continue;
    }
    ok += 1; deptOk += 1; bytes += size; deptBytes += size;
    okRows.push([shaVerdict === 'sha-ok' ? 'OK-sha' : (shaVerdict === 'n/a' ? 'OK-size' : 'OK(' + shaVerdict + ')'), f, String(size)]);
  }
}
flushDept(lastDept);

if (badRows.length) {
  for (const r of badRows) console.log(`${r[0]}  ${r[1].padEnd(52)} ${r[2].padStart(12)}  ${r[3]}`);
} else if (arg !== '--all') {
  for (const r of okRows) console.log(`${r[0]}  ${r[1].padEnd(52)} ${r[2].padStart(12)}`);
}
const label = arg === '--all' ? '全量' : arg;
console.log(`\n${label}: ${ok} 卷一致 / ${bad} 卷不一致 · 合计 ${(bytes / 1048576).toFixed(1)} MB · sha256 核对 ${shaChecked} 卷`);
console.log(`media-v1 附件总数 ${(rel.assets || []).length}`);
process.exit(bad ? 1 : 0);
