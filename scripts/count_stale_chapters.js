#!/usr/bin/env node
// scripts/count_stale_chapters.js [dept]
// 统计「正文比成片新」的章数（可续跑判据）；不带参数=全库。
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const argv = process.argv.slice(2);
const plain = argv.includes('--plain');
const dept = argv.find((a) => !a.startsWith('--')) || null;
const root = path.resolve(__dirname, '..');

function scan(d, deptName) {
  let tot = 0;
  let stale = 0;
  let noVid = 0;
  for (const s of fs.readdirSync(d)) {
    const cd = path.join(d, s, 'chapters');
    if (!fs.existsSync(cd)) continue;
    for (const c of fs.readdirSync(cd)) {
      const doc = path.join(cd, c, 'docs', 'zh.md');
      if (!fs.existsSync(doc)) continue;
      tot += 1;
      const mp4 = path.join(root, 'platform', 'courses', deptName, s, c, 'video', 'lesson.mp4');
      if (!fs.existsSync(mp4)) { noVid += 1; stale += 1; continue; }
      if (fs.statSync(doc).mtimeMs > fs.statSync(mp4).mtimeMs) stale += 1;
    }
  }
  return { tot, stale, noVid };
}

const names = dept ? [dept] : fs.readdirSync(path.join(root, 'departments'));
const targets = names.map((n) => [path.join(root, 'departments', n), n]);
let T = 0;
let S = 0;
let N = 0;
for (const [t, n] of targets) {
  if (!fs.existsSync(t) || !fs.statSync(t).isDirectory()) continue;
  const r = scan(t, n);
  T += r.tot; S += r.stale; N += r.noVid;
  if (dept && !plain) console.log(`${dept}: ${r.stale} / ${r.tot} 章待渲（无成片 ${r.noVid}）`);
}
if (plain) console.log(S);
else if (!dept) console.log(`全库: ${S} / ${T} 章待渲（无成片 ${N}）`);
process.exit(0);
