#!/usr/bin/env node
/**
 * scripts/report_standards.js —— 底本层只读报表（standards/ 现在有什么）
 *
 * 为什么需要它：`standards/` 是全仓数据量最大、结构最杂的一层（units.json / 底本.json /
 * materials / axes / doc-config 并存）。要回答「这一层现在到底有多少数据」，
 * 以前只能靠零散命令拼；这个脚本一次报清，且**只读**、输出稳定（可做手册的 capture）。
 *
 * 统计口径：
 *   · 单元数与汉字数优先取 units.json 的 counts 字段（派生器写进去的现算值），
 *     缺失时才回落到逐条累加 —— 不重算正文，避免与派生器口径不一致。
 *   · 只报「有哪些、多少」，不判断对错；对错是各门 --check 与门禁的事。
 *
 * 用法：
 *   node scripts/report_standards.js
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const STD = path.join(ROOT, 'standards');

const dirs = fs.readdirSync(STD, { withFileTypes: true })
  .filter((e) => e.isDirectory() && !e.name.startsWith('_') && e.name !== 'materials')
  .map((e) => e.name)
  .sort();

let withUnits = 0;
let withDiben = 0;
let units = 0;
let hanzi = 0;
const courseNoUnits = [];
const otherDirs = [];

/** 课程底本目录的特征：有 doc-config / axes / 底本 / 补章登记 之一（数据与服务目录没有这些） */
const isCourseDir = (dir) => ['doc-config.json', 'axes.json', '底本.json', '补章登记.json']
  .some((f) => fs.existsSync(path.join(dir, f)));

for (const name of dirs) {
  const dir = path.join(STD, name);
  const uPath = path.join(dir, 'units.json');
  if (fs.existsSync(path.join(dir, '底本.json'))) withDiben += 1;
  if (!fs.existsSync(uPath)) {
    (isCourseDir(dir) ? courseNoUnits : otherDirs).push(name);
    continue;
  }
  withUnits += 1;
  let d = null;
  try { d = JSON.parse(fs.readFileSync(uPath, 'utf8')); } catch { continue; }
  const c = d.counts || {};
  if (Number.isFinite(c.units)) units += c.units;
  else if (Array.isArray(d.units)) units += d.units.length;
  if (Number.isFinite(c.hanzi)) hanzi += c.hanzi;
  else if (Array.isArray(d.units)) hanzi += d.units.reduce((n, u) => n + (Number(u.hanzi) || 0), 0);
}

const matDir = path.join(STD, 'materials');
const materials = fs.existsSync(matDir)
  ? fs.readdirSync(matDir, { withFileTypes: true }).filter((e) => e.isDirectory()).length
  : 0;

const fmt = (n) => n.toLocaleString('en-US');

console.log(`standards/ 底本层：${dirs.length} 个课程目录`);
console.log(`  有 units.json   ${String(withUnits).padStart(3)} 门`);
console.log(`  有 底本.json    ${String(withDiben).padStart(3)} 门`);
console.log(`  materials       ${String(materials).padStart(3)} 套`);
console.log(`  单元合计    ${fmt(units).padStart(9)} 条`);
console.log(`  汉字合计    ${fmt(hanzi).padStart(9)}`);
if (courseNoUnits.length || otherDirs.length) {
  const all = [...courseNoUnits, ...otherDirs].sort();
  console.log(`  无 units.json    ${String(all.length).padStart(2)} 个（${all.join('、')}）`);
  console.log('                  —— 多为无母本课程（正文自写/手册线）或共享数据目录（zhongyao 有底本无 units）');
}
