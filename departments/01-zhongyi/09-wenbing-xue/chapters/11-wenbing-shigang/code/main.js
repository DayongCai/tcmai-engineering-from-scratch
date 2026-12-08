#!/usr/bin/env node
/**
 * 第 11 章 · 温病学的历史不是人名表，是四次「入口」的更换
 *
 *   node code/main.js
 *
 * 数据：本页 docs/zh.md 现算；不外引任何数字。
 * 口径：
 *   · 汉字只数正文，不含代码块与表格分隔行。
 *   · 四家关键词各组必须 ≥1 次，否则说明本章缺了某一家（结构自检，不是文献计量）。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const DOC = path.join(__dirname, '..', 'docs', 'zh.md');

/** 四组词：吴又可层 / 叶天士层 / 吴鞠通层 / 薛雪层 */
const FAMILIES = {
  戾气: ['戾气', '异气', '口鼻'],
  卫气营血: ['卫气营血', '卫分', '气分', '营分', '血分'],
  三焦: ['上焦', '中焦', '下焦'],
  湿热: ['湿热', '湿温'],
};

const read = () => fs.readFileSync(DOC, 'utf8');

/** 去掉代码块与表格分隔行，只留正文 */
function body(md) {
  return md
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .filter((l) => !/^\|[\s:|-]+\|$/.test(l.trim()))
    .join('\n');
}

const hanzi = (s) => (String(s).match(/[\u4e00-\u9fa5]/g) || []).length;

function shape(md) {
  const b = body(md);
  const lines = b.split('\n');
  return {
    hanzi: hanzi(b),
    h1: lines.filter((l) => /^#\s/.test(l)).length,
    h2: lines.filter((l) => /^##\s/.test(l)).length,
    tables: lines.filter((l) => l.trim().startsWith('|') && l.includes('|')).length,
    paras: lines.filter((l) => l.trim() && !/^[|#>\-*\d]/.test(l.trim())).length,
  };
}

/** 四家关键词命中 */
function families(md) {
  const b = body(md);
  const out = {};
  for (const [name, words] of Object.entries(FAMILIES)) {
    out[name] = words.reduce((a, w) => a + (b.split(w).length - 1), 0);
  }
  return out;
}

/** 结构自检：四家各有着落？ */
function verdict(fam) {
  const missing = Object.entries(fam).filter(([, n]) => n < 1).map(([k]) => k);
  return missing.length ? `缺：${missing.join('、')}` : '四家各有着落';
}

/** 三条判据表是否在正文里 */
function criteriaTable(md) {
  const rows = body(md).split('\n').filter((l) => l.startsWith('|'));
  const has = (k) => rows.some((l) => l.includes(k));
  return { 入口: has('入口'), 分层: has('分层'), 治法顺序: has('治法顺序') };
}

function main() {
  const md = read();
  const s = shape(md);
  const fam = families(md);
  const v = verdict(fam);
  const t = criteriaTable(md);
  console.log(`正文（不含代码块）：${s.hanzi} 汉字 · ${s.h2} 个二级小节 · ${s.tables} 行表格 · ${s.paras} 个成段段落`);
  console.log(`四家关键词：${Object.entries(fam).map(([k, n]) => `${k} ${n}`).join(' / ')}`);
  console.log(`判断：${v}`);
  console.log(`三条判据表：${Object.entries(t).map(([k, ok]) => `${k}${ok ? '✓' : '✗'}`).join(' ')}`);
  console.log('边界：本章为温病学史的结构分析（入口/分层/治法顺序），引文只到篇名与句级，不构成诊疗依据。');
  return { shape: s, families: fam, verdict: v, criteria: t };
}

if (require.main === module) main();

module.exports = { read, body, hanzi, shape, families, verdict, criteriaTable, main, FAMILIES };
