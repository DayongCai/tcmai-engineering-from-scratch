'use strict';
/**
 * repin_chapter_code.js —— 正文改过之后，把各章 code/main.test.js 里钉住的实测值重算。
 *
 * 为什么需要：每章的单元测试钉着「正文规模 / 引文数 / 判断句数 / 关键词命中」，
 * 这些数是从 docs/zh.md 现算的；一旦给正文加了承接段，钉值就过期，CI 的
 * tests/test_chapter_code.js 会红（本地 npm run check 不含这一项）。
 *
 * 用法：node scripts/repin_chapter_code.js departments/09-jichu/06-shengli-xue
 * 只改 test 里的数字，不改断言逻辑与判别函数。
 */
const fs = require('fs');
const path = require('path');

const course = process.argv[2] || 'departments/09-jichu/06-shengli-xue';
const cdir = path.join(course, 'chapters');
let n = 0;

for (const c of fs.readdirSync(cdir).sort()) {
  if (!/^\d\d-/.test(c)) continue;
  const dir = path.join(cdir, c);
  const mainPath = path.join(dir, 'code', 'main.js');
  const testPath = path.join(dir, 'code', 'main.test.js');
  if (!fs.existsSync(mainPath) || !fs.existsSync(testPath)) continue;

  const mod = require(path.resolve(mainPath));
  if (!mod.shape || !mod.read) { console.log('skip(no shape/read)', c); continue; }
  const md = mod.read();
  const s = mod.shape(md);
  const cit = mod.citations ? mod.citations(md) : null;
  const jud = mod.judgments ? mod.judgments(md) : null;
  const kw = mod.keywords ? mod.keywords(md) : null;

  let src = fs.readFileSync(testPath, 'utf8');
  const before = src;

  src = src.replace(/^test\('正文规模：[^']*'/m,
    `test('正文规模：${s.hanzi} 汉字 / ${s.h2} 个二级 / ${s.h3} 个三级 / ${s.h4} 个四级 / ${s.tables} 行表格 / ${s.paras} 段'`);
  for (const k of ['hanzi', 'h1', 'h2', 'h3', 'h4', 'tables', 'paras']) {
    src = src.replace(new RegExp(`(assert\\.strictEqual\\(s\\.${k},\\s*)\\d+`, 'g'), `$1${s[k]}`);
  }
  src = src.replace(/(r\.shape\.hanzi,\s*)\d+/g, `$1${s.hanzi}`);

  if (cit) {
    src = src.replace(/^test\('引文 \d+ 条、加粗判断句 \d+ 条/m, `test('引文 ${cit.length} 条、加粗判断句 ${jud ? jud.length : 0} 条`);
    src = src.replace(/(assert\.strictEqual\(c\.length,\s*)\d+/g, `$1${cit.length}`);
    if (jud) src = src.replace(/(assert\.strictEqual\(judgments\(md\)\.length,\s*)\d+/g, `$1${jud.length}`);
  }

  if (kw && mod.KEYWORDS) {
    src = src.replace(/^test\('关键词命中：[^']*'/m,
      `test('关键词命中：${mod.KEYWORDS.map((k) => `${k} ${kw[k]}`).join(' / ')}'`);
    const body = mod.KEYWORDS.map((k) => `    ${k}: ${kw[k]},`).join('\n');
    src = src.replace(/(assert\.deepStrictEqual\(keywords\(md\),\s*\{)[\s\S]*?(\n  \}\);)/, `$1\n${body}$2`);
  }

  if (src !== before) {
    fs.writeFileSync(testPath, src, 'utf8');
    n += 1;
    console.log('updated', c);
  }
}
console.log('共更新', n, '章');
