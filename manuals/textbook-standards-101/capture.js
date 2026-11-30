#!/usr/bin/env node
/**
 * manuals/textbook-standards-101/capture.js —— 重出这本手册里的每一条命令输出
 *
 * 正文里的契约长这样（必须在围栏之外，否则只是示例）：
 *
 *   <!-- run: node scripts/check_root_hygiene.js -->
 *   ```console
 *   ✅ 仓库整洁度：…
 *   ```
 *
 * 用法：
 *   node manuals/textbook-standards-101/capture.js --check    # 重跑并与正文比对，不一致 exit 1（CI 跑这个）
 *   node manuals/textbook-standards-101/capture.js --write    # 重出（写完必须人读一遍）
 *   node manuals/textbook-standards-101/capture.js            # 只打印每条命令的现状
 *
 * 两个实现细节（都踩过）：
 *   · 只在**围栏外**识别 run 标记 —— 8.1 节里有用 ```markdown 包着的示例，不能被当成真标记执行；
 *   · 命令以仓库根为 cwd、通过系统 shell 执行，所以正文里允许 `| tail -5` 这类管道，
 *     代价是管道会吞掉退出码（capture 只比对输出，退出码仅作提示）。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const MD = path.join(__dirname, 'index.md');
const MODE = process.argv.includes('--write') ? 'write'
  : process.argv.includes('--check') ? 'check' : 'report';

function norm(s) {
  return String(s)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function run(cmd) {
  const r = spawnSync(cmd, { cwd: ROOT, shell: true, encoding: 'utf8', timeout: 10 * 60 * 1000 });
  return { code: r.status, out: norm(`${r.stdout || ''}${r.stderr || ''}`) };
}

/** 扫描出所有「围栏外」的 run 块（1-based 行号语义按数组下标保存） */
function findBlocks(lines) {
  const out = [];
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = line.match(/^<!-- run: (.+?) -->\s*$/);
    if (!m) continue;
    if (!/^\s*```console\s*$/.test(lines[i + 1] || '')) continue;
    let j = i + 2;
    const body = [];
    while (j < lines.length && !/^\s*```\s*$/.test(lines[j])) { body.push(lines[j]); j += 1; }
    out.push({ cmd: m[1].trim(), marker: i, bodyStart: i + 2, bodyEnd: j, body: body.join('\n') });
    i = j;
  }
  return out;
}

/** 把本次 capture 的时间/版本/commit 写进 manual.json（版本行从这三项来，不读当前 HEAD） */
function stampMeta() {
  const metaPath = path.join(__dirname, 'manual.json');
  if (!fs.existsSync(metaPath)) return;
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  meta.captured_at = new Date().toISOString().slice(0, 10);
  try {
    meta.captured_commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    meta.captured_commit = meta.captured_commit || 'unknown';
  }
  try {
    meta.captured_version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  } catch {
    // 保持原值
  }
  fs.writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`已更新 manual.json：${meta.captured_version} · ${meta.captured_commit} · ${meta.captured_at}`);
}

let text = fs.readFileSync(MD, 'utf8');
const blocks = findBlocks(text.split(/\r?\n/));
if (!blocks.length) {
  console.error('✗ index.md 里没有围栏外的 `<!-- run: … -->` 标记 —— 这本手册没有可核的命令块');
  process.exit(1);
}

let bad = 0;
const rewrites = [];

blocks.forEach((b, i) => {
  const n = i + 1;
  const { code, out } = run(b.cmd);
  const label = `[${n}/${blocks.length}] ${b.cmd}`;

  if (MODE === 'report') {
    console.log(`${code === 0 ? '✓' : '✗'} ${label}  (exit ${code}, ${out.split('\n').length} 行)`);
    return;
  }

  if (out === norm(b.body)) {
    console.log(`✓ ${label}`);
    return;
  }

  bad += 1;
  console.error(`✗ ${label} —— 输出与正文不一致`);
  if (MODE === 'write') {
    rewrites.push({ ...b, out });
    console.error('  待写入');
    return;
  }
  const a = norm(b.body).split('\n');
  const c = out.split('\n');
  for (let k = 0; k < Math.max(a.length, c.length); k += 1) {
    if ((a[k] || '') !== (c[k] || '')) {
      console.error(`  第一处差异在第 ${k + 1} 行`);
      console.error(`    正文: ${JSON.stringify(a[k] || '')}`);
      console.error(`    实跑: ${JSON.stringify(c[k] || '')}`);
      break;
    }
  }
});

if (MODE === 'write' && rewrites.length) {
  const lines = text.split(/\r?\n/);
  // 从后往前替换，避免行号漂移
  for (const b of rewrites.sort((x, y) => y.marker - x.marker)) {
    const next = b.out.split('\n');
    lines.splice(b.bodyStart, b.bodyEnd - b.bodyStart, ...next);
  }
  fs.writeFileSync(MD, lines.join('\n'), 'utf8');

  console.log(`\n已重出 ${rewrites.length} 处；请人读一遍确认文字讲的就是这个输出。`);
  stampMeta();
  process.exit(0);
}

if (MODE === 'write') {
  console.log('\n✓ 全部一致，无需重出。');
  stampMeta();
  process.exit(0);
}

if (MODE === 'check') {
  if (bad) {
    console.error(`\n✗ ${bad}/${blocks.length} 条命令输出与正文不一致。`);
    console.error('  跑 `node manuals/textbook-standards-101/capture.js --write` 重出，并复核正文叙述。');
    process.exit(1);
  }
  console.log(`\n✓ ${blocks.length} 条命令输出与正文一致。`);
}
