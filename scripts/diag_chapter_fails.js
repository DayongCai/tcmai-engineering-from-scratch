#!/usr/bin/env node
/**
 * scripts/diag_chapter_fails.js —— 章节门失败台账（逐章直跑，拿到真实失败行）
 *
 * 为什么需要它：`tests/test_chapter_code.js` 把每章的 node --test 输出塞进一条 error，
 * 日志里只剩尾部 50 行，失败子测试的 stack 被截掉 —— 从 CI 日志统计只能得出
 * 「391 条没有行号」这种假象（实际只有 6 条真抓不到）。要按类型派单，就得逐章直跑。
 *
 * 用法：
 *   node scripts/diag_chapter_fails.js              # 全量，结果落 %LOCALAPPDATA%/Temp/chapter-fails.tsv
 *   node scripts/diag_chapter_fails.js --limit=60   # 只跑前 N 章（冒烟）
 *   CONC=8 node scripts/diag_chapter_fails.js       # 并发数（默认 6）
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { ROOT, loadCurriculum, subjectStatus } = require('./lib');

const LIMIT = Number((process.argv.find((a) => a.startsWith('--limit')) || '').split('=')[1] || 0);
const CONC = Number(process.env.CONC || 6);
const OUT = path.join(process.env.LOCALAPPDATA || '.', 'Temp', 'chapter-fails.tsv');

function chapters() {
  const out = [];
  for (const s of loadCurriculum().departments.flatMap((d) => d.subjects)) {
    if (subjectStatus(s).built === 0) continue;
    const dir = path.join(ROOT, s.path, 'chapters');
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const cdir = path.join(dir, name);
      if (!fs.statSync(cdir).isDirectory()) continue;
      const tf = path.join(cdir, 'code', 'main.test.js');
      if (!fs.existsSync(tf)) continue;
      out.push({ rel: `${s.path}/chapters/${name}`, dir: cdir, tf });
    }
  }
  return out;
}

function runTest(c) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--test', 'code/main.test.js'], { cwd: c.dir });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}

/** 从一个 TAP 输出里取全部失败子测试：名字 + 断言行号 */
function parseFailBlocks(out) {
  const fails = [];
  let cur = null;
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^not ok \d+ - (.+)$/);
    if (m) { cur = { name: m[1], ln: null }; fails.push(cur); continue; }
    if (!cur) continue;
    if (/^\s*(ok|not ok) \d+ - /.test(line)) { cur = null; continue; }
    const st = line.match(/TestContext\.<anonymous> \([^)]*main\.test\.js:(\d+):\d+\)/);
    if (st) cur.ln = Number(st[1]);
  }
  return fails;
}

function classify(text) {
  if (!text) return '无行号';
  if (/deepStrictEqual/.test(text)) return 'deepEqual';
  if (/assert\.(?:strictEqual|equal)\(\s*(?:c|quiz)\.title/.test(text)) return '章题不一致';
  if (/汉字/.test(text)) return '体量·汉字';
  if (/实质段/.test(text)) return '体量·实质段';
  if (/段落\s*\d+\s*个|includes\('段落/.test(text)) return '体量·段落';
  if (/节\s*\d+\s*节/.test(text)) return '体量·节数';
  if (/assert\.match\(/.test(text)) return '正则断言';
  if (/assert\.ok\(/.test(text)) return 'ok断言';
  if (/assert\.(?:strictEqual|equal)\(/.test(text)) return 'strictEqual其它';
  return '其它';
}

(async () => {
  const all = chapters();
  const list = LIMIT ? all.slice(0, LIMIT) : all;
  const rows = [];
  let idx = 0;
  let done = 0;

  async function worker() {
    while (idx < list.length) {
      const c = list[idx++];
      const r = await runTest(c);
      done++;
      if (done % 200 === 0) process.stderr.write(`  … ${done}/${list.length}\n`);
      if (r.code === 0) continue;
      const src = fs.readFileSync(c.tf, 'utf8').split(/\r?\n/);
      for (const f of parseFailBlocks(r.out)) {
        const text = f.ln ? (src[f.ln - 1] || '').trim() : '';
        rows.push([c.rel, f.name, f.ln || '', text, classify(text)]);
      }
    }
  }

  await Promise.all(Array.from({ length: CONC }, worker));

  fs.writeFileSync(OUT, '章\t子测试\t行号\t断言行\t类别\n' + rows.map((r) => r.join('\t')).join('\n') + '\n', 'utf8');

  const byKind = new Map();
  for (const r of rows) byKind.set(r[4], (byKind.get(r[4]) || 0) + 1);
  const chaptersWithFails = new Set(rows.map((r) => r[0])).size;
  console.log(`失败章 ${chaptersWithFails} / ${list.length} · 失败断言 ${rows.length}`);
  for (const [k, v] of [...byKind.entries()].sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log(`\n明细: ${OUT}`);
})();
