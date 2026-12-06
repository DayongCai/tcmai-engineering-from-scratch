#!/usr/bin/env node
/**
 * check_chapter_code_pins.js —— 章节单测里「钉住的实测值」是否还跟正文对得上
 *
 * 为什么需要它：每章 code/main.test.js 钉着「正文规模 / 引文数 / 判断句数 / 关键词命中」，
 * 这些数是从 docs/zh.md 现算的。正文一改（例如插入「承接上一章」），钉值就过期，
 * 而 CI 的 tests/test_chapter_code.js 才会红——本地 npm run check 不含这一项，
 * 于是「本地全绿、CI 红」。本脚本只比钉值，不跑全部断言，几十秒能扫完全库。
 *
 * 用法：node scripts/check_chapter_code_pins.js [--report]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REPORT = process.argv.includes('--report');

const FIELDS = ['hanzi', 'h1', 'h2', 'h3', 'h4', 'tables', 'paras'];
const bad = [];
let scanned = 0;
let pinned = 0;

for (const dept of fs.readdirSync(path.join(ROOT, 'departments')).sort()) {
  const ddir = path.join(ROOT, 'departments', dept);
  if (!fs.statSync(ddir).isDirectory()) continue;
  for (const slug of fs.readdirSync(ddir).sort()) {
    const cdir = path.join(ddir, slug, 'chapters');
    if (!fs.existsSync(cdir)) continue;
    for (const c of fs.readdirSync(cdir).sort()) {
      if (!/^\d\d-/.test(c)) continue;
      const dir = path.join(cdir, c);
      const mainPath = path.join(dir, 'code', 'main.js');
      const testPath = path.join(dir, 'code', 'main.test.js');
      if (!fs.existsSync(mainPath) || !fs.existsSync(testPath)) continue;
      scanned += 1;
      const label = `${dept}/${slug}/${c}`;
      let mod;
      const origLog = console.log;
      try {
        delete require.cache[require.resolve(mainPath)];
        console.log = () => {};              // main.js 模块级会打印正文摘要，扫全库时静音
        mod = require(mainPath);
      } catch (e) {
        console.log = origLog;
        bad.push(`${label}: main.js 加载失败（${e.message.split('\n')[0]}）`);
        continue;
      } finally {
        console.log = origLog;
      }
      if (!mod.shape || !mod.read) continue;
      const md = mod.read();
      const s = mod.shape(md);
      const test = fs.readFileSync(testPath, 'utf8');
      const diffs = [];

      for (const k of FIELDS) {
        const m = test.match(new RegExp(`assert\\.strictEqual\\(s\\.${k},\\s*(\\d+)\\)`));
        if (m && Number(m[1]) !== s[k]) diffs.push(`s.${k}: 钉 ${m[1]} ≠ 实 ${s[k]}`);
      }
      if (mod.citations) {
        const m = test.match(/assert\.strictEqual\(c\.length,\s*(\d+)\)/);
        const n = mod.citations(md).length;
        if (m && Number(m[1]) !== n) diffs.push(`citations: 钉 ${m[1]} ≠ 实 ${n}`);
      }
      if (mod.judgments) {
        const m = test.match(/assert\.strictEqual\(judgments\(md\)\.length,\s*(\d+)\)/);
        const n = mod.judgments(md).length;
        if (m && Number(m[1]) !== n) diffs.push(`judgments: 钉 ${m[1]} ≠ 实 ${n}`);
      }
      if (mod.keywords && mod.KEYWORDS) {
        const kw = mod.keywords(md);
        const block = test.match(/assert\.deepStrictEqual\(keywords\(md\),\s*\{([\s\S]*?)\n\s*\}\)/);
        if (block) {
          for (const mm of block[1].matchAll(/(\S+?):\s*(\d+)/g)) {
            const k = mm[1];
            if (Number(mm[2]) !== kw[k]) diffs.push(`keywords.${k}: 钉 ${mm[2]} ≠ 实 ${kw[k]}`);
          }
        }
      }
      if (diffs.length) {
        pinned += 1;
        bad.push(`${label}:\n    ${diffs.join('\n    ')}`);
      }
    }
  }
}

if (bad.length) {
  console.error(`✗ ${bad.length}/${scanned} 章的单元测试钉值与正文不一致（跑 npm run code:repin <课程目录>）`);
  const show = REPORT ? bad : bad.slice(0, 8);
  show.forEach((b) => console.error(`  ${b}`));
  if (!REPORT && bad.length > 8) console.error(`  …其余 ${bad.length - 8} 章加 --report 查看`);
  process.exit(1);
}
console.log(`✓ 章节单测钉值与正文一致（扫描 ${scanned} 章）`);
