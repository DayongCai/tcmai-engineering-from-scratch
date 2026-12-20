#!/usr/bin/env node
// scripts/probe_media_assets.js [filter] [concurrency]
// 对 media-v1 的 .tar 附件逐个发 Range: 0-0（走 API 资产端点，返回 302 到签名地址），
// 只有 200/206 才算能下载。state=uploaded 只说明记录在，不能证明内容真落了盘。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawn } = require('node:child_process');

const filter = process.argv[2] || '';
const CONC = Number(process.argv[3] || 4);
const root = path.resolve(__dirname, '..');
const tok = fs.readFileSync(path.join(root, '.github-token'), 'utf8').trim();
const api = 'https://api.github.com/repos/DayongCai/tcm-course-media/releases/tags/media-v1';
const tmpDir = path.join(process.env.LOCALAPPDATA || '/tmp', 'Temp');
const sink = path.join(tmpDir, 'probe.json');

execFileSync('curl', ['-sS', '--max-time', '120', '-H', `Authorization: Bearer ${tok}`,
  '-H', 'Accept: application/vnd.github+json', api, '-o', sink], { maxBuffer: 64 * 1024 * 1024 });
const rel = JSON.parse(fs.readFileSync(sink, 'utf8'));
const tars = (rel.assets || []).filter((a) => a.name.endsWith('.tar') && a.name.includes(filter));

function probe(a, attempt) {
  return new Promise((resolve) => {
    const out = path.join(tmpDir, `probe_${a.id}.bin`);
    const p = spawn('curl', ['-sS', '-L', '--max-time', '90', '-r', '0-0', '-o', out, '-w', '%{http_code}',
      '-H', `Authorization: Bearer ${tok}`, '-H', 'Accept: application/octet-stream',
      `https://api.github.com/repos/DayongCai/tcm-course-media/releases/assets/${a.id}`]);
    let buf = '';
    p.stdout.on('data', (d) => { buf += d.toString(); });
    p.on('close', () => {
      const code = buf.trim();
      if ((code === '200' || code === '206') || attempt >= 2) resolve({ code: /^\d{3}$/.test(code) ? code : 'ERR' });
      else probe(a, attempt + 1).then(resolve);
    });
    p.on('error', () => resolve({ code: 'ERR' }));
  });
}

(async () => {
  let next = 0;
  let ok = 0;
  const bad = [];
  async function worker() {
    while (true) {
      const i = next++;
      if (i >= tars.length) return;
      const a = tars[i];
      const { code } = await probe(a, 0);
      if (code === '200' || code === '206') ok += 1;
      else { bad.push(`${a.name} (${(a.size / 1048576).toFixed(0)} MB) -> HTTP ${code}`); console.log(`✗ ${a.name} -> ${code}`); }
    }
  }
  await Promise.all(Array.from({ length: CONC }, () => worker()));
  console.log(`\n可下载 ${ok} / ${tars.length} · 失败 ${bad.length}`);
  if (bad.length) fs.writeFileSync('scratch/probe_media_bad.txt', bad.join('\n') + '\n');
  process.exit(bad.length ? 1 : 0);
})();
