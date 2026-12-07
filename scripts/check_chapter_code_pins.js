#!/usr/bin/env node
/**
 * check_chapter_code_pins.js —— 逐章跑 code/main.test.js，替 CI 提前抓「钉值过期」
 *
 * 为什么不再靠正则比对：全库至少四种写法（s.hanzi / EXPECT 块 / hanzi(doc) / 聚合对象 a.hits），
 * 每补一种就漏下一种，门自己会假绿（已经假绿过两次，都是 CI 红了才发现）。
 * 这里直接跑测试，谁也别猜；8 并发把 2,169 章压到分钟级。
 *
 * 用法：
 *   node scripts/check_chapter_code_pins.js            全库
 *   node scripts/check_chapter_code_pins.js departments/09-jichu/12-yaoli-xue   只跑一门
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
const WORKERS = 8;

function collect(dir, out) {
  if (!fs.existsSync(dir)) return out;
  const chapters = path.join(dir, 'chapters');
  if (fs.existsSync(chapters)) {
    for (const d of fs.readdirSync(chapters).sort()) {
      if (!/^\d\d-/.test(d)) continue;
      const t = path.join(chapters, d, 'code', 'main.test.js');
      if (fs.existsSync(t)) out.push(t);
    }
    return out;
  }
  // 系目录：逐个课程进去
  for (const d of fs.readdirSync(dir).sort()) {
    const sub = path.join(dir, d);
    if (!fs.statSync(sub).isDirectory()) continue;
    collect(sub, out);
  }
  return out;
}

function runOne(file) {
  return new Promise((resolve) => {
    const cwd = path.dirname(path.dirname(file));          // 章目录
    const rel = path.relative(cwd, file).split(path.sep).join('/');   // code/main.test.js
    const p = spawn(process.execPath, ['--test', rel], { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => resolve({ file, code, out }));
  });
}

(async () => {
  const scope = only ? path.resolve(ROOT, only) : path.join(ROOT, 'departments');
  const files = collect(fs.existsSync(scope) ? scope : path.join(ROOT, 'departments'), []);
  if (!files.length) {
    console.error(`✗ 没找到可跑的 main.test.js（范围：${scope}）`);
    process.exit(2);
  }

  const bad = [];
  let i = 0;
  async function worker() {
    while (i < files.length) {
      const f = files[i++];
      const r = await runOne(f);
      if (r.code !== 0) {
        const fail = (r.out.match(/# fail (\d+)/) || [])[1] || '?';
        const first = (r.out.match(/^not ok \d+ - (.+)$/m) || [])[1] || '';
        const exp = (r.out.match(/expected: ([\d.]+)/) || [])[1];
        const act = (r.out.match(/actual: ([\d.]+)/) || [])[1];
        bad.push({
          rel: path.relative(ROOT, f).split(path.sep).join('/'),
          fail, first: first.slice(0, 40), exp, act,
        });
      }
    }
  }
  await Promise.all(Array.from({ length: WORKERS }, worker));

  if (bad.length) {
    console.error(`✗ ${bad.length}/${files.length} 章的单元测试未通过（先跑 npm run code:repin <课程目录>）`);
    for (const b of bad.slice(0, 10)) {
      console.error(`  ${b.rel}`);
      console.error(`    失败 ${b.fail} 项：${b.first}${b.exp ? `　钉 ${b.exp} ≠ 实 ${b.act}` : ''}`);
    }
    if (bad.length > 10) console.error(`  …其余 ${bad.length - 10} 章`);
    process.exit(1);
  }
  console.log(`✓ 章节单元测试全过（${files.length} 章，${WORKERS} 并发）`);
})();
