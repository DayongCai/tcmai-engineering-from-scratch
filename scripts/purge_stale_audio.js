#!/usr/bin/env node
// scripts/purge_stale_audio.js [dept]/[subject] | [dept]
// 删掉 narration/audio/ 里编号超出当前讲稿段数的 mp3——
// 正文改写后段数变少，旧的 011.mp3、012.mp3 会留下来，
// 让台账误报「audio/ 里有 N 个 mp3，讲稿记了 M 个文件」，也把时长算歪。
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');

const target = process.argv[2] || '';
if (!target) {
  console.error('用法: purge_stale_audio.js <dept> 或 <dept>/<subject>');
  process.exit(1);
}

const subjects = [];
const asDept = path.join(root, 'departments', target);
if (fs.existsSync(asDept) && fs.statSync(asDept).isDirectory()) {
  for (const s of fs.readdirSync(asDept)) {
    if (fs.existsSync(path.join(asDept, s, 'chapters'))) subjects.push([target, s]);
  }
} else {
  const [dept, subject] = target.split('/');
  subjects.push([dept, subject]);
}

let removed = 0;
let touched = 0;
for (const [dept, subject] of subjects) {
  const base = path.join(root, 'platform', 'courses', dept, subject);
  if (!fs.existsSync(base)) continue;
  for (const c of fs.readdirSync(base)) {
    const narr = path.join(base, c, 'narration');
    const lj = path.join(narr, 'lesson.json');
    const adir = path.join(narr, 'audio');
    if (!fs.existsSync(lj) || !fs.existsSync(adir)) continue;
    let segs = [];
    try { segs = JSON.parse(fs.readFileSync(lj, 'utf8')).segments || []; } catch { continue; }
    let hit = 0;
    for (const f of fs.readdirSync(adir)) {
      const m = f.match(/^(\d{3})\.mp3$/);
      if (!m) continue;
      if (Number(m[1]) > segs.length) { fs.unlinkSync(path.join(adir, f)); hit += 1; }
    }
    if (hit) { removed += hit; touched += 1; }
  }
}
console.log(`清理多余 mp3：${removed} 个文件 / ${touched} 章`);
