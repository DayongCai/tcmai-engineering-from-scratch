#!/usr/bin/env node
/**
 * scripts/normalize_doc_sections.js —— 把「二级小节 9 个」的章收敛到 8，内容一字不动
 *
 * 背景：`audit_course_docs.js` 要求 `##` 二级小节 4–8 个（含「代价与边界」）。
 * 库里有 219 章写成 9 个，多出来的那一节全部是结构性标题（课程信息 / 免责声明 /
 * 练习 / 进阶思考 / 考核与自检 / 运行与验证），不是正文内容。
 * 处置：把多出的那一个结构性标题降为加粗行（`## X` → `**X**`），**正文字符一个不动**，
 * 汉字数不变（`## ` 与 `**`…`**` 均非汉字），因此不会打乱任何字数钉值。
 *
 * 用法：
 *   node scripts/normalize_doc_sections.js --dry     # 只列计划
 *   node scripts/normalize_doc_sections.js --write   # 落盘
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff]/g;
const MIN = 4, MAX = 8;

// 降级优先级：越靠前越"纯结构"，降级后阅读影响越小
const ORDER = ['课程信息', '免责声明', '练习', '进阶思考', '考核与自检', '运行与验证', '资料来源', '主要参考'];

const dry = process.argv.includes('--dry');
const write = process.argv.includes('--write');
if (!dry && !write) { console.error('用法：--dry | --write'); process.exit(2); }

function sections(md) {
  // 与 audit_course_docs 同口径：`## 资料来源（主要参考）` 不计入「实质小节」
  return [...md.matchAll(/^##\s+(.+)$/gm)]
    .map((m) => ({ title: m[1].trim(), raw: m[0], index: m.index }))
    .filter((s) => !/^(资料来源|主要参考)/.test(s.title));
}

const plan = [];
for (const dept of fs.readdirSync(path.join(ROOT, 'departments')).sort()) {
  const dp = path.join(ROOT, 'departments', dept);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const sub of fs.readdirSync(dp).sort()) {
    const sp = path.join(dp, sub);
    if (!fs.statSync(sp).isDirectory()) continue;
    const cd = path.join(sp, 'chapters');
    if (!fs.existsSync(cd)) continue;
    for (const ch of fs.readdirSync(cd).sort()) {
      if (!fs.statSync(path.join(cd, ch)).isDirectory()) continue;
      const f = path.join(cd, ch, 'docs', 'zh.md');
      if (!fs.existsSync(f)) continue;
      const md = fs.readFileSync(f, 'utf8');
      const secs = sections(md);
      if (secs.length <= MAX) continue;
      const need = secs.length - MAX;
      const chosen = [];
      for (const key of ORDER) {
        for (const s of secs) {
          if (chosen.length >= need) break;
          if (chosen.includes(s)) continue;
          if (s.title.startsWith(key)) chosen.push(s);
        }
        if (chosen.length >= need) break;
      }
      plan.push({ f, rel: `${dept}/${sub}/${ch}`, before: secs.length, need, chosen: chosen.map((s) => s.title) });
    }
  }
}

let fixed = 0, manual = [];
for (const p of plan) {
  if (p.chosen.length < p.need) { manual.push(p); continue; }
  let md = fs.readFileSync(p.f, 'utf8');
  const hzBefore = (md.match(CJK) || []).length;
  for (const title of p.chosen) {
    const line = `## ${title}`;
    const re = new RegExp('^' + line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'm');
    if (!re.test(md)) { console.error('!! 定位失败', p.rel, line); continue; }
    md = md.replace(re, `**${title}**`);
  }
  const hzAfter = (md.match(CJK) || []).length;
  const secsAfter = sections(md).length;
  if (hzAfter !== hzBefore) { console.error('!! 汉字数变化，跳过', p.rel, hzBefore, hzAfter); continue; }
  if (secsAfter < MIN || secsAfter > MAX) { console.error('!! 落点越界，跳过', p.rel, secsAfter); continue; }
  if (write) fs.writeFileSync(p.f, md);
  fixed++;
  if (dry) console.log(`${p.rel.padEnd(50)} ${p.before} → ${secsAfter}  降级：${p.chosen.join(' / ')}`);
}
console.log(`\n${dry ? '[dry] ' : ''}计划 ${plan.length} 章 · 处理 ${fixed} 章 · 需手工 ${manual.length} 章`);
for (const m of manual) console.log('  手工：', m.rel, m.before, '节 ·', m.chosen.join(' / '));
