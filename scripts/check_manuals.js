#!/usr/bin/env node
/**
 * scripts/check_manuals.js —— 跑遍所有手册的 capture 校验
 *
 * 每本手册自带 capture.js（`--check` 重跑正文里的 `<!-- run: -->` 命令并逐字比对）。
 * 这个脚本负责「找齐」并汇总：新增一本手册不需要改 CI 或 package.json。
 *
 * 用法：
 *   node scripts/check_manuals.js
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const MANUALS = path.join(ROOT, 'manuals');

if (!fs.existsSync(MANUALS)) {
  console.log('manuals/ 不存在，跳过');
  process.exit(0);
}

const books = fs.readdirSync(MANUALS, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .filter((name) => fs.existsSync(path.join(MANUALS, name, 'capture.js')))
  .sort();

if (!books.length) {
  console.log('manuals/ 下没有带 capture.js 的手册，跳过');
  process.exit(0);
}

let failed = 0;
for (const name of books) {
  const script = path.join(MANUALS, name, 'capture.js');
  const rel = path.relative(ROOT, script).replace(/\\/g, '/');
  console.log(`\n── ${name} ──`);
  const r = spawnSync(process.execPath, [script, '--check'], { cwd: ROOT, stdio: 'inherit' });
  if (r.status !== 0) failed += 1;
  else console.log(`✓ ${rel}`);
}

if (failed) {
  console.error(`\n✗ ${failed}/${books.length} 本手册的命令块与实跑不一致。`);
  console.error('  逐本跑 `--write` 重出，并复核正文叙述。');
  process.exit(1);
}
console.log(`\n✓ ${books.length} 本手册的命令块全部一致。`);
