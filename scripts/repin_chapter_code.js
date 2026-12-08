'use strict';
/**
 * repin_chapter_code.js —— 正文改过之后，把各章 code/main.test.js 里钉住的实测值重算。
 *
 * 做法不看写法：直接跑该章单测，读 AssertionError 的 expected/actual 与堆栈行号，
 * 把那一行的钉值换成实测值，重跑，直到通过（最多 20 轮）。
 * 这样四种写法（s.hanzi / EXPECT 块 / hanzi(doc) / 聚合对象 a.hits）都能修，不用一种一种猜。
 *
 * 用法：node scripts/repin_chapter_code.js departments/09-jichu/12-yaoli-xue
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const course = process.argv[2];
if (!course) {
  console.error('用法：node scripts/repin_chapter_code.js departments/<系>/<课>');
  process.exit(2);
}

function runTest(chapterDir) {
  const r = spawnSync(process.execPath, ['--test', 'code/main.test.js'], { cwd: chapterDir, encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout || ''}${r.stderr || ''}` };
}

function firstNumericFailure(out, chapterDir) {
  const blocks = out.split(/^not ok \d+ - /m).slice(1);
  for (const b of blocks) {
    const exp = (b.match(/expected: (-?[\d.]+)/) || [])[1];
    const act = (b.match(/actual: (-?[\d.]+)/) || [])[1];
    const loc = b.match(/\(([^()]+main\.test\.js):(\d+):(\d+)\)/);
    if (exp && act && exp !== act && loc) {
      return { exp, act, file: loc[1], line: Number(loc[2]) };
    }
  }
  return null;
}

/**
 * 对象型钉值：deepStrictEqual(report().size, { hanzi: 3048, sections: 7, ... })
 * node --test 的深度比较输出形如
 *     +   hanzi: 3721,      ← actual
 *     -   hanzi: 3048,      ← expected
 * 按 key 配对，把文件里 `key: 旧值` 换成实测量。
 */
function objectFailures(out) {
  const blocks = out.split(/^not ok \d+ - /m).slice(1);
  const pairs = [];
  for (const b of blocks) {
    if (!/Expected values to be strictly deep-equal/.test(b)) continue;
    const act = new Map();
    const exp = new Map();
    for (const line of b.split('\n')) {
      let m = line.match(/^\s*\+\s+([A-Za-z_][\w]*):\s*(.+?),?\s*$/);
      if (m) act.set(m[1], m[2].replace(/,$/, '').trim());
      m = line.match(/^\s*-\s+([A-Za-z_][\w]*):\s*(.+?),?\s*$/);
      if (m) exp.set(m[1], m[2].replace(/,$/, '').trim());
    }
    for (const [k, v] of act) {
      if (exp.has(k) && exp.get(k) !== v) pairs.push({ key: k, exp: exp.get(k), act: v });
    }
  }
  return pairs;
}

const cdir = path.join(course, 'chapters');
let fixed = 0;
for (const c of fs.readdirSync(cdir).sort()) {
  if (!/^\d\d-/.test(c)) continue;
  const dir = path.join(cdir, c);
  const test = path.join(dir, 'code', 'main.test.js');
  if (!fs.existsSync(test)) continue;

  let changed = false;
  for (let round = 0; round < 20; round += 1) {
    const r = runTest(dir);
    if (r.code === 0) break;

    // 先试数值型（单值断言）
    const f = firstNumericFailure(r.out, dir);
    if (f) {
      const lines = fs.readFileSync(f.file, 'utf8').split('\n');
      const idx = f.line - 1;
      if (idx < 0 || idx >= lines.length) break;
      const before = lines[idx];
      const after = before.replace(new RegExp(`\\b${f.exp.replace('.', '\\.')}\\b`), f.act);
      if (after === before) break;
      lines[idx] = after;
      fs.writeFileSync(f.file, lines.join('\n'), 'utf8');
      changed = true;
      continue;
    }

    // 再试对象型（deepStrictEqual 整块钉值）
    const pairs = objectFailures(r.out);
    if (!pairs.length) break;
    let text = fs.readFileSync(test, 'utf8');
    let touched = false;
    for (const p of pairs) {
      const re = new RegExp(`(\\b${p.key}:\\s*)${p.exp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
      if (re.test(text)) {
        text = text.replace(re, `$1${p.act}`);
        touched = true;
      }
    }
    if (!touched) break;
    fs.writeFileSync(test, text, 'utf8');
    changed = true;
  }
  if (changed) {
    const r = runTest(dir);
    const state = r.code === 0 ? 'OK' : '仍有失败';
    if (r.code === 0) fixed += 1;
    console.log('repin', c, state);
  }
}
console.log('重钉完成：', fixed, '章通过');
