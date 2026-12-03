#!/usr/bin/env node
/**
 * build_rewrite_backlog.js —— 「判断层待写」清单（按系分组）
 *
 * 为什么要有这份清单：教材正文已出版（进五卷），缺的是判断层（N.1–N.5 注入块，
 * 或外源书的章首块/按语）。判断层只能人写，脚本不许编。清单把「还剩多少章、多少段、
 * 大概多少万字」量出来，并按系分组——同一系的课共用术语与接口，一起补返工最少。
 *
 * 两类待写都收：
 *   ① 有 rewrite-plan.json 但没写完（草稿）：缺 N.2/N.5，每章按 2 段算；
 *   ② 连 rewrite-plan 都还没有的课（无 plan）：按「整门缺」算，每章 2 段。
 * 判断层已经齐的（注入块 / 章首块 / 按语）不进清单——判据与 report_textbook_depth.js 一致。
 *
 * 输出：standards/REWRITE-待写清单.md，并打印汇总。
 * 用法：node scripts/build_rewrite_backlog.js [--json]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const STD = path.join(ROOT, 'standards');
const OUT = path.join(STD, 'REWRITE-待写清单.md');
const asJson = process.argv.includes('--json');
const hanzi = (s) => (String(s || '').match(/[\u4e00-\u9fff]/g) || []).length;
const CJK = /[\u4e00-\u9fa5]/g;
const PER_CHAPTER = 2600;  // 本轮 6 门实测：判断层 2,024–2,908 汉字/章，取中位
const P_BLOCK = /^##\s+N\.\d/m;
const P_INLINE = /^>\s*\*\*(本章要回答的问题|本章问题|判断层|依据|一句话|判据)\*\*|^\s*\*\*(按语|辨析|判据)\*\*/m;

// ① 有 rewrite-plan 的课
const rows = [];
for (const d of fs.readdirSync(STD)) {
  const p = path.join(STD, d, 'rewrite-plan.json');
  if (!fs.existsSync(p)) continue;
  const plan = JSON.parse(fs.readFileSync(p, 'utf8'));
  const chs = plan.chapters || [];
  const n2done = chs.filter((c) => hanzi(c.n2) >= 200).length;
  const n5done = chs.filter((c) => hanzi(c.n5) >= 200).length;
  let need = (chs.length - n2done) + (chs.length - n5done);
  // ③ 已经注入了、但判断层只是「过门线」的课：n2 每章 200–600 汉字，
  // 读起来像三条结论而不是一节判断。这类课时报表会算「已完工」，
  // 但拿它当判断层是自欺，所以单列一档，按每章补 n2+n5 计。
  // hand 属主：教材由 build_textbook_from_units 从 standards/<dir>/textbook-hand.json 生成，
  // 判断层不在 plan 里。这类课的 plan 可能是空的（甚至是后补的），不能按 plan 判「待写」。
  const handP = [path.join(STD, d, 'textbook-hand.json'), path.join(STD, plan.subject || '', 'textbook-hand.json')]
    .some((x) => fs.existsSync(x));
  const n2s = chs.map((c) => hanzi(c.n2)).filter((x) => x > 0).sort((a, b) => a - b);
  const n2med = n2s.length ? n2s[Math.floor(n2s.length / 2)] : 0;
  let thin = false;
  if (handP) need = 0;
  if (need === 0 && n2med > 0 && n2med < 650) { thin = true; need = chs.length * 2; }
  rows.push({
    dept: plan.dept || '', dir: d, book: plan.book || plan.subject || d,
    subject: plan.subject || d, chapters: chs.length, need, thin, n2med,
    authority: plan.authority || 'plan',
    status: plan.status || 'complete', noPlan: false,
    n3given: chs.filter((c) => hanzi(c.n3) >= 60).length,
    quiz: chs.filter((c) => (c.check || []).length > 0).length,
    per: null,
  });
}

// ② 连 plan 都没有的课：按教材章扫判断层
// 注意：plan 的目录名与学科目录名常不一致（standards/waike ↔ 11-zhongyi-waike-xue），
// 所以先用 plan 里的 dept/subject 建索引，不能拿目录名去猜。
const planned = new Set(rows.map((r) => `${r.dept}/${r.subject}`));
const deptDir = path.join(ROOT, 'departments');
for (const dept of fs.existsSync(deptDir) ? fs.readdirSync(deptDir).sort() : []) {
  const dp = path.join(deptDir, dept);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const subject of fs.readdirSync(dp).sort()) {
    const sp = path.join(dp, subject);
    if (!fs.statSync(sp).isDirectory()) continue;
    const metaP = path.join(sp, 'meta.json');
    if (!fs.existsSync(metaP)) continue;
    const meta = JSON.parse(fs.readFileSync(metaP, 'utf8'));
    const tb = meta.textbook || {};
    if (tb.layer === 'handbook') continue;                       // 体例例外
    if (planned.has(`${dept}/${subject}`)) continue;             // 已有 plan（目录名可能不同）
    if (fs.existsSync(path.join(STD, tb.slug || subject, 'rewrite-plan.json'))) continue;
    const dir = path.join(ROOT, 'textbooks', dept, subject);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => /^\d+-第\d+章-.*\.md$/.test(f));
    if (!files.length) continue;
    let judged = 0, hz = 0;
    for (const f of files) {
      const t = fs.readFileSync(path.join(dir, f), 'utf8');
      hz += (t.match(CJK) || []).length;
      if (P_BLOCK.test(t) || P_INLINE.test(t)) judged += 1;
    }
    if (judged === files.length) continue;                       // 已有判断层
    rows.push({
      dept, dir: `${dept}/${subject}`, book: (tb.external && tb.external.title) || meta.title || subject,
      subject, chapters: files.length, need: (files.length - judged) * 2,
      status: 'none', noPlan: true, n3given: 0, quiz: 0,
      per: Math.round(hz / files.length),
    });
  }
}

// 已知判断层形态的课（外源并章书的章首块）不在上面两个分支里漏掉：它们 judged=全部，故不入清单

const done = rows.filter((r) => !r.noPlan && r.need === 0);
const todo = rows.filter((r) => r.noPlan || r.need > 0);
const byDept = [...new Set(todo.map((r) => r.dept))].sort();
const est = (r) => Math.round((r.need / 2) * PER_CHAPTER);
const sum = (a, f) => a.reduce((n, r) => n + f(r), 0);

if (asJson) {
  console.log(JSON.stringify({ done, todo }, null, 2));
  process.exit(0);
}

const L = [];
L.push('# 判断层待写清单（按系）');
L.push('');
L.push('本清单由 `node scripts/build_rewrite_backlog.js` 生成，判据与 `scripts/report_textbook_depth.js` 相同：');
L.push('教材章里既无 `## N.x` 注入块、也无章首块/按语的，才进「待写」。');
L.push('');
L.push(`- 已完工：**${done.length} 门 / ${sum(done, (r) => r.chapters)} 章**`);
const handOwned = rows.filter((r) => r.authority === 'hand');
if (handOwned.length) {
  L.push(`- hand 属主：**${handOwned.length} 门**（判断层在 \`textbook-hand.json\`，教材由 build_textbook_from_units 渲染；` +
    `plan 里的 chapters 仅存副本，标注 authority=hand）：${handOwned.map((r) => r.book).join('、')}`);
}
L.push(`- 待写：**${todo.length} 门 / ${sum(todo, (r) => r.chapters)} 章 / ${sum(todo, (r) => r.need)} 段**` +
  `（预计 **${(sum(todo, est) / 10000).toFixed(1)} 万汉字**，按判断层 ${PER_CHAPTER} 汉字/章估）`);
L.push('');
L.push('口径说明：');
L.push('');
L.push('- 一段 = 一章的 N.2 或 N.5（各 ≥200 汉字是硬门，实际写到 2,600 汉字/章才算达标）；');
L.push('- 「无 plan」= 这门课连 `standards/<slug>/rewrite-plan.json` 都还没有，补前要先跑');
L.push('  `node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"`；');
L.push('- 「草稿」= 已有 plan 但 N.2/N.5 没写满，可直接派给写手；');
L.push('- handbook（结课/轮转/实践）按体例例外不计。');
L.push('');
L.push('## 按系汇总');
L.push('');
L.push('| 系 | 门 | 章 | 缺口段 | 预计汉字 |');
L.push('|---|--:|--:|--:|--:|');
for (const d of byDept) {
  const rs = todo.filter((r) => r.dept === d);
  L.push(`| ${d} | ${rs.length} | ${sum(rs, (r) => r.chapters)} | ${sum(rs, (r) => r.need)} | ${(sum(rs, est) / 10000).toFixed(1)} 万 |`);
}
L.push('');
for (const d of byDept) {
  const rs = todo.filter((r) => r.dept === d).sort((a, b) => b.need - a.need || a.dir.localeCompare(b.dir));
  L.push(`## ${d}（${rs.length} 门 / ${sum(rs, (r) => r.chapters)} 章 / ${sum(rs, (r) => r.need)} 段 / 约 ${(sum(rs, est) / 10000).toFixed(1)} 万汉字）`);
  L.push('');
  L.push('| 课 | 目录 | 章 | 字/章 | 缺口段 | 预计汉字 | 状态 |');
  L.push('|---|---|--:|--:|--:|--:|---|');
  for (const r of rs) {
    L.push(`| ${r.book}${r.book === r.subject ? '' : `（${r.subject}）`} | \`${r.noPlan ? 'standards/?（无 plan）' : `standards/${r.dir}`}\` | ${r.chapters} | ${r.per || '—'} | ${r.need} | ${(est(r) / 10000).toFixed(2)} 万 | ${r.noPlan ? '无 plan' : r.authority === 'hand' ? 'hand 属主（判断层在 textbook-hand.json）' : r.thin ? `薄 · n2 中位 ${r.n2med}` : `草稿 ${r.n3given}/${r.chapters} N.3`} |`);
  }
  L.push('');
}
L.push('## 怎么补');
L.push('');
L.push('```bash');
L.push('# 无 plan 的课：先出骨架（章号取自教材文件，不猜）');
L.push('node scripts/make_rewrite_skeleton.js <dept>/<subject> <slug> "<书名>"');
L.push('# 有 plan 的课：直接派分片，写完合并注入');
L.push('node scripts/merge_rewrite_parts.js <slug>');
L.push('python scripts/apply_rewrite_block.py --slug <slug>');
L.push('node tests/test_rewrite_blocks.js');
L.push('node scripts/build_rewrite_backlog.js   # 刷新本清单');
L.push('```');
L.push('');

fs.writeFileSync(OUT, L.join('\n'), 'utf8');
console.log(`✓ ${path.relative(ROOT, OUT)}`);
console.log(`  已完工 ${done.length} 门 / ${sum(done, (r) => r.chapters)} 章；` +
  `待写 ${todo.length} 门 / ${sum(todo, (r) => r.chapters)} 章 / ${sum(todo, (r) => r.need)} 段` +
  `（约 ${(sum(todo, est) / 10000).toFixed(1)} 万汉字）`);
