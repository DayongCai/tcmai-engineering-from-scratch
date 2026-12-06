#!/usr/bin/env node
/**
 * check_chapter_code_pins.js —— 章节单测里「钉住的实测值」是否还跟正文对得上
 *
 * 为什么要它：每章 code/main.test.js 钉着从 docs/zh.md 现算的数（正文规模、引文数、
 * 判断句数、关键词命中，或整块 EXPECT）。正文一改（例如插入「承接上一章」），钉值就过期，
 * 而 CI 的 tests/test_chapter_code.js 才会红——本地 npm run check 不含这一项，
 * 于是「本地全绿、CI 红」。本脚本只比钉值、不跑全部断言，4 秒扫完全库。
 *
 * 两种写法都认：
 *   ① shape/read 派：assert.strictEqual(s.hanzi, N) / c.length / keywords(md)
 *   ② analyze/EXPECT 派：const EXPECT = { hanzi: N, ... }（方剂学、儿科护理学、中药资源学 31 章）
 *
 * 用法：node scripts/check_chapter_code_pins.js [--report]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const REPORT = process.argv.includes('--report');
const FIELDS = ['hanzi', 'h1', 'h2', 'h3', 'h4', 'tables', 'paras'];
const EXPECT_RE = /const EXPECT = (\{[\s\S]*?[\r\n]\};?)/;

const bad = [];
let scanned = 0;

function evalExpect(src) {
  const m = String(src).match(EXPECT_RE);
  if (!m) return null;
  const body = m[1].replace(/;\s*$/, '');
  try { return Function(`return (${body});`)(); } catch (e) { return null; }
}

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
        console.log = () => {};
        mod = require(mainPath);
      } catch (e) {
        console.log = origLog;
        bad.push(`${label}: main.js 加载失败（${e.message.split('\n')[0]}）`);
        continue;
      } finally {
        console.log = origLog;
      }

      const test = fs.readFileSync(testPath, 'utf8');
      const diffs = [];
      let checked = false;

      if (mod.shape && mod.read) {
        const md = mod.read();
        const s = mod.shape(md);
        checked = true;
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
              if (Number(mm[2]) !== kw[mm[1]]) diffs.push(`keywords.${mm[1]}: 钉 ${mm[2]} ≠ 实 ${kw[mm[1]]}`);
            }
          }
        }
      }

      if (mod.analyze) {
        const exp = evalExpect(test);
        if (exp) {
          checked = true;
          const A = mod.analyze();
          for (const [k, v] of Object.entries(exp)) {
            const a = A[k];
            // EXPECT 里的 tables 是紧凑写法 [[cols,rows],…]，analyze() 给的是富对象——按紧凑形比。
            if (k === 'tables' && Array.isArray(v) && Array.isArray(a)) {
              const compact = a.map((t) => [t.cols, t.rows]);
              if (JSON.stringify(v) !== JSON.stringify(compact)) {
                diffs.push(`EXPECT.tables: 钉 ${JSON.stringify(v)} ≠ 实 ${JSON.stringify(compact)}`);
              }
              continue;
            }
            if (typeof v === 'number' && typeof a === 'number' && v !== a) diffs.push(`EXPECT.${k}: 钉 ${v} ≠ 实 ${a}`);
            else if (Array.isArray(v) && Array.isArray(a) && JSON.stringify(v) !== JSON.stringify(a)) {
              diffs.push(`EXPECT.${k}: 钉 ${JSON.stringify(v)} ≠ 实 ${JSON.stringify(a)}`);
            }
          }
        }
      }

      if (!checked) continue;
      if (diffs.length) bad.push(`${label}:\n    ${diffs.join('\n    ')}`);
    }
  }
}

if (bad.length) {
  console.error(`✗ ${bad.length}/${scanned} 章的单元测试钉值与正文不一致（跑 npm run code:repin <课程目录>）`);
  (REPORT ? bad : bad.slice(0, 8)).forEach((b) => console.error(`  ${b}`));
  if (!REPORT && bad.length > 8) console.error(`  …其余 ${bad.length - 8} 章加 --report 查看`);
  process.exit(1);
}
console.log(`✓ 章节单测钉值与正文一致（扫描 ${scanned} 章）`);
