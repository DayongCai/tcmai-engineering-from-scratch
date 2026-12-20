#!/usr/bin/env node
// scripts/fix_publish_json.js <dept>/<subject>
// 只重传某门课的 <subject>-publish.json：删净同名附件 → 上传 → 回读确认。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const course = process.argv[2];
if (!course) { console.error('用法: fix_publish_json.js <dept>/<subject>'); process.exit(1); }
const subj = course.split('/').pop();
const name = `${subj}-publish.json`;
const file = path.join('D:/tcm-media', course, 'publish.json');
const root = path.resolve(__dirname, '..');
const tok = fs.readFileSync(path.join(root, '.github-token'), 'utf8').trim();
const api = 'https://api.github.com/repos/DayongCai/tcm-course-media';
const up = 'https://uploads.github.com/repos/DayongCai/tcm-course-media';
const relId = '460690089';
const sink = path.join(process.env.LOCALAPPDATA || '/tmp', 'Temp', 'fixpub.json');

function curl(args) {
  return execFileSync('curl', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}
const size = fs.statSync(file).size;
for (let i = 0; i < 5; i++) {
  curl(['-sS', '--max-time', '120', '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
    `${api}/releases/tags/media-v1`, '-o', sink]);
  const rel = JSON.parse(fs.readFileSync(sink, 'utf8'));
  const hits = (rel.assets || []).filter((a) => a.name === name);
  if (hits.some((a) => a.size === size)) { console.log(`= ${name} 已在（${size}）`); process.exit(0); }
  for (const a of hits) {
    curl(['-sS', '-X', 'DELETE', '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
      `${api}/releases/assets/${a.id}`, '-o', sink]);
    console.log(`- 删旧 ${name} id ${a.id}`);
  }
  const code = curl(['-sS', '--max-time', '300', '-X', 'POST', `${up}/releases/${relId}/assets?name=${encodeURIComponent(name)}`,
    '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
    '-H', 'Content-Type: application/octet-stream', '--data-binary', `@${file}`, '-o', sink, '-w', '%{http_code}']);
  console.log(`  POST ${name} http=${code}`);
  if (code === '201') {
    // 回读确认
    curl(['-sS', '--max-time', '120', '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/vnd.github+json',
      `${api}/releases/tags/media-v1`, '-o', sink]);
    const r2 = JSON.parse(fs.readFileSync(sink, 'utf8'));
    const ok = (r2.assets || []).some((a) => a.name === name && a.size === size);
    console.log(ok ? `✅ ${name} 回读一致（${size}）` : '✗ 回读不一致');
    process.exit(ok ? 0 : 1);
  }
}
console.log('✗ 5 次都没传上');
process.exit(1);
