#!/usr/bin/env node
/**
 * scripts/list_ungrounded.js <dept>/<subject> —— 列出该课所有不接地的 check 题及候选原句
 *
 * 「接地」的口径：check 题正确选项里，至少有一个 4 字片段逐字出现在本章 docs/zh.md 正文中
 * （去空白、去标点后比对）。不接地的题要改成正文里的原句，而不是改成一个看似合理的说法。
 *
 * 用法：node scripts/list_ungrounded.js 01-zhongyi/05-zhongyi-zhen-duan-xue
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const target = process.argv[2];
if (!target) {
  console.error('用法: node scripts/list_ungrounded.js 08-wuguan/04-yanke-guangxue-yanguang');
  process.exit(2);
}
const [dept, slug] = target.split('/');
const DIR = path.join(ROOT, 'departments', dept, slug, 'chapters');
const strip = (s) => String(s || '').replace(/[\s\p{P}]/gu, '');
const hanzi = (s) => (s.match(/[\u4e00-\u9fff]/g) || []).length;

function sentences(doc) {
  return doc.split(/[。！？；\n]/).map((s) => s.trim()).filter((s) => hanzi(s) >= 12);
}

let n = 0;
for (const ch of fs.readdirSync(DIR)) {
  const qp = path.join(DIR, ch, 'quiz.json');
  const dp = path.join(DIR, ch, 'docs/zh.md');
  if (!fs.existsSync(qp) || !fs.existsSync(dp)) continue;
  const doc = fs.readFileSync(dp, 'utf8');
  const body = strip(doc);
  const sents = sentences(doc);
  const raw = JSON.parse(fs.readFileSync(qp, 'utf8'));
  const qs = Array.isArray(raw) ? raw : (raw.questions || []);
  qs.forEach((q, i) => {
    const st = q.stage || q.phase;
    if (st !== 'check') return;
    const opts = q.options || q.choices || [];
    const ans = opts[q.correct ?? q.answer];
    const a = strip(ans);
    let hit = false;
    for (let k = 0; k + 4 <= a.length && !hit; k += 1) if (body.includes(a.slice(k, k + 4))) hit = true;
    if (hit) return;
    n += 1;
    const grams = new Set();
    for (let k = 0; k + 2 <= a.length; k += 1) grams.add(a.slice(k, k + 2));
    const ranked = sents
      .map((s) => {
        let sc = 0;
        for (let k = 0; k + 2 <= strip(s).length; k += 1) if (grams.has(strip(s).slice(k, k + 2))) sc += 1;
        return { s, sc };
      })
      .sort((x, y) => y.sc - x.sc)
      .slice(0, 3);
    console.log(`\n[${ch}] #${i} (${st}) 现选项: ${ans}`);
    console.log(`  题干: ${String(q.q || q.question || '').slice(0, 70)}`);
    console.log(`  解释: ${String(q.explain || '').slice(0, 60)}`);
    for (const r of ranked) console.log(`  候选(${r.sc}): ${r.s.slice(0, 90)}`);
  });
}
console.log(`\n不接地 check 题 ${n} 道`);
process.exit(n ? 1 : 0);
