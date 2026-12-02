#!/usr/bin/env node
/**
 * scripts/precheck_quote_edit.js —— 改章节引文前先看清这一门的三件事
 *
 * 为什么要有这一步：给经典课补【词解】这件事，每次踩的坑都不同，但坑的位置固定在三处：
 *   ① 引文体例   这门课的引文是独立 blockquote、MOTTO 行内、还是表格里的「」
 *   ② 统计口径   各章 code/main.js 有没有「把所有 > 行算引文」这类会随改动漂移的统计
 *   ③ 体量钉值   各章 code/main.test.js 钉了汉字/节/表/行/引文，改完必须逐章 repin
 *
 * 一次全看，比改完再一章章排查省事。做完两门（内经选读、金匮要略）后把流程固化成这支。
 *
 * 用法：
 *   node scripts/precheck_quote_edit.js --slug 09-wenbing-xue
 *   node scripts/precheck_quote_edit.js --slug 02-yi-gu-wen --json
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const SLUG = (args.find((a) => a.startsWith('--slug')) || '').split('=')[1] || '';
const JSON_OUT = args.includes('--json');

if (!SLUG) {
  console.error('用法：node scripts/precheck_quote_edit.js --slug <课程 slug>');
  process.exit(1);
}

/** 找课程目录（departments/<dept>/<slug>） */
function courseDir(slug) {
  const depts = fs.readdirSync(path.join(ROOT, 'departments'));
  for (const d of depts) {
    const p = path.join(ROOT, 'departments', d, slug);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const BASE = courseDir(SLUG);
if (!BASE) {
  console.error(`✗ 找不到课程目录：${SLUG}`);
  process.exit(1);
}

const CJ = JSON.parse(fs.readFileSync(path.join(BASE, 'chapters.json'), 'utf8'));
const rows = [];

for (const c of CJ.chapters || []) {
  const dir = path.join(BASE, 'chapters', c.slug);
  const doc = path.join(dir, 'docs', 'zh.md');
  const main = path.join(dir, 'code', 'main.js');
  const test = path.join(dir, 'code', 'main.test.js');
  if (!fs.existsSync(doc)) continue;
  const md = fs.readFileSync(doc, 'utf8');
  const js = fs.existsSync(main) ? fs.readFileSync(main, 'utf8') : '';
  const ts = fs.existsSync(test) ? fs.readFileSync(test, 'utf8') : '';

  const count = (re) => (md.match(re) || []).length;
  rows.push({
    slug: c.slug,
    n: c.n,
    // ① 体例
    blockAll: count(/^> 「/gm),                       // 独立引文块（旧式）
    motto: count(/^> \*\*MOTTO:\*\* 「/gm),            // MOTTO 行内引文
    yuanwen: count(/【原文】/g),                       // 已按新格式
    inlineQuote: count(/「[^」]{12,}/g) - count(/^> 「/gm), // 其余行内引号（粗估）
    hasChuchu: count(/【出处】/g),
    hasCijie: count(/【词解】/g),
    hasAn: count(/【按】/g),
    // ② 统计口径：main.js 里是否有「所有 > 行」这类会漂移的统计
    riskyQuoteStat: /quoteLines:\s*lines\.filter\(\(l\)\s*=>\s*\/\^>/?.test(js),
    hasMainJs: Boolean(js),
    // ③ 体量钉值：test 里钉了哪些量
    pinsHanzi: /stats\.hanzi|EXPECT\.hanzi/.test(ts),
    pinsQuote: /quoteLines|quotes/.test(ts),
    hasTest: Boolean(ts),
  });
}

if (JSON_OUT) {
  console.log(JSON.stringify(rows, null, 1));
  process.exit(0);
}

const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
console.log(`═══ ${SLUG} · ${rows.length} 章 ═══\n`);

console.log('【① 引文体例】');
console.log(`  独立引文块（> 「）」${sum('blockAll')} 处 · MOTTO 行内 ${sum('motto')} 处 · ` +
            `已用【原文】${sum('yuanwen')} 处`);
console.log(`  已带【出处】${sum('hasChuchu')} · 【词解】${sum('hasCijie')} · 【按】${sum('hasAn')}`);
const kinds = new Set();
if (sum('blockAll')) kinds.add('blockquote');
if (sum('motto')) kinds.add('MOTTO 行内');
if (sum('yuanwen')) kinds.add('【原文】标记');
console.log(`  判定：${[...kinds].join(' + ') || '无可识别的引文块'}`);

console.log('\n【② 统计口径风险】');
const risky = rows.filter((r) => r.riskyQuoteStat);
if (risky.length) {
  console.log(`  ⚠ ${risky.length} 章的 main.js 把「所有 > 行」都算引文 —— 补词解后会虚增，需先改：`);
  for (const r of risky.slice(0, 8)) console.log(`    · ${r.slug}`);
  if (risky.length > 8) console.log(`    …另 ${risky.length - 8} 章`);
} else {
  console.log('  ✓ 未见「所有 > 行」式统计');
}

console.log('\n【③ 体量钉值】');
const pinned = rows.filter((r) => r.hasTest && (r.pinsHanzi || r.pinsQuote));
console.log(`  钉了汉字/引文的章：${pinned.length} / ${rows.length}` +
            (pinned.length ? '（改完须逐章 repin）' : ''));
if (pinned.length) {
  console.log('  repin 命令（--only 用 endsWith 匹配，必须写全路径）：');
  for (const r of pinned.slice(0, 3)) {
    console.log(`    node scripts/repin_chapter_tests.js --fix --only=${SLUG}/chapters/${r.slug}`);
  }
  if (pinned.length > 3) console.log(`    …其余 ${pinned.length - 3} 章同式`);
}

console.log('\n【动手顺序】');
console.log('  1. 按①判定统一引文格式（补【原文】【出处】），逐处补【词解】');
console.log(`  2. 若②有风险：先改 main.js 的统计口径（排除【词解】/【按】/【出处】与空引用行）`);
console.log('  3. 逐章 repin（若③有钉值）');
console.log('  4. 复测：各章 node --test code/main.test.js 应 0 fail');
console.log('  5. 全库：check_course_docs_quality + test_curriculum_contract 双绿');
