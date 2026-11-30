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

// ── Keep 层：PDF 是否与源同步 ──
// PDF 由浏览器 print-to-pdf 生成，不会随 md 自动重建。manifest.json 记着每本 PDF 生成时的
// 源文件指纹；对不上就说明「正文改了、PDF 还是旧的」——这种不一致留在仓库里比没有 PDF 更糟。
const PDFDIR = path.join(ROOT, 'site', 'manuals-pdf');
const MANIFEST = path.join(PDFDIR, 'manifest.json');
if (!fs.existsSync(MANIFEST)) {
  if (fs.existsSync(PDFDIR) && fs.readdirSync(PDFDIR).some((f) => f.endsWith('.pdf'))) {
    console.warn('⚠ site/manuals-pdf/ 里有 PDF 但没有 manifest.json —— 跑 `npm run manuals:pdf` 重出');
  } else {
    console.log('（未生成 PDF，跳过 Keep 校验；需要时跑 `npm run manuals:pdf`）');
  }
  process.exit(0);
}

const crypto = require('node:crypto');
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
const stale = [];

for (const [slug, rec] of Object.entries(manifest.books || {})) {
  const pdf = path.join(PDFDIR, `${slug}.pdf`);
  const md = path.join(MANUALS, slug, 'index.md');
  const mj = path.join(MANUALS, slug, 'manual.json');
  if (!fs.existsSync(pdf)) stale.push(`${slug}：manifest 有记录，但 PDF 不见了`);
  else if (!fs.existsSync(md)) stale.push(`${slug}：PDF 还在，但 manuals/${slug}/ 已删除`);
  else if (sha256(md) !== rec.index_md) stale.push(`${slug}：index.md 改过，PDF 没重出`);
  else if (sha256(mj) !== rec.manual_json) stale.push(`${slug}：manual.json 改过，PDF 没重出`);
}

for (const mdDir of books) {
  if (!manifest.books?.[mdDir]) stale.push(`${mdDir}：有手册但没有对应 PDF（跑 \`npm run manuals:pdf\`）`);
}

if (stale.length) {
  // 只警告不阻断：重出 PDF 需要浏览器，不能因为「贡献者机器上没装 Chrome」就把 PR 卡死。
  // 仓库里的过期 PDF 由 CI 的 rebuild-artifacts 重出并提交（同样是一条 diff，可复核）。
  console.warn(`\n⚠ ${stale.length} 处手册 PDF 与源不一致（不阻断，CI 会重出）：`);
  for (const s of stale) console.warn(`  · ${s}`);
  console.warn('\n  本地：`npm run manuals:pdf`（需 Chrome / Edge / Chromium）');
  process.exit(0);
}
console.log(`✓ ${Object.keys(manifest.books).length} 本手册 PDF 与源同步（manifest 指纹一致）。`);
