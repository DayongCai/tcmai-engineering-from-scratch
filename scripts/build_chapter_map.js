#!/usr/bin/env node
/**
 * build_chapter_map.js —— 课程章 ↔ 教材章 的覆盖登记（chapter-map.json）
 *
 * 为什么需要它：教材是导入的整本书（如中药学 30 章），课程是按教学单元编的（14 章），
 * 章数差本身不是缺口。要判「教材有哪几章没人讲」，必须有逐章的映射登记——
 * 依据是每章 docs/zh.md 章首的「**教材出处:**」行（教材·第11–14章·…）。
 *
 * 关键事实（脚本会打印）：全库 2,169 章里只有 640 章写了「教材出处」行。
 * 所以本表的结论分三类，不能混为一谈：
 *   已登记-覆盖齐全 / 已登记-有未覆盖章 / 未登记（章首无出处行，覆盖不可判）
 *
 * 用法：
 *   node scripts/build_chapter_map.js --write   写 chapter-map.json + data/chapter-coverage.json
 *   node scripts/build_chapter_map.js --check   与磁盘比对（漂移即红）
 *   node scripts/build_chapter_map.js            只打印覆盖表
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// standards/<标准>/chapter-map.json 已经把「课程章 → 教材章」写好过一遍（177 份）。
// 章首没写出处行的章，先来这里取，而不是让人重判一次。
const STD_MAPS = (() => {
  const out = {};
  const sdir = path.join(ROOT, 'standards');
  if (!fs.existsSync(sdir)) return out;
  for (const name of fs.readdirSync(sdir)) {
    const f = path.join(sdir, name, 'chapter-map.json');
    if (!fs.existsSync(f)) continue;
    try {
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      if (j && j.chapters && typeof j.chapters === 'object') out[name] = j.chapters;
    } catch (e) { /* 坏文件跳过 */ }
  }
  return out;
})();

function bestStdMap(chapterSlugs) {
  let best = null;
  let bestHit = 0;
  for (const [name, map] of Object.entries(STD_MAPS)) {
    let hit = 0;
    for (const c of chapterSlugs) if (map[c]) hit += 1;
    if (hit > bestHit) { best = name; bestHit = hit; }
  }
  if (!best || bestHit < Math.max(3, Math.floor(chapterSlugs.length / 2))) return null;
  return { name: best, map: STD_MAPS[best] };
}
const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');

const hanzi = (s) => (String(s).match(/[\u4e00-\u9fa5]/g) || []).length;

/** 中文数字 → 整数（1–99，够章号用）：一 二 三 … 十 十一 … 二十 二十一 … */
function cn2num(s) {
  const D = { 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
  const t = String(s).trim();
  if (!t) return NaN;
  if (t === '十') return 10;
  const m = t.match(/^([一二三四五六七八九])?十([一二三四五六七八九])?$/);
  if (m) return (m[1] ? D[m[1]] : 1) * 10 + (m[2] ? D[m[2]] : 0);
  if (t.length === 1 && t in D) return D[t];
  return NaN;
}

/** 从「教材出处」行里取教材章号：支持 第11–14章 / 第11、12、13、14章 / 第 3 章 / 11.1–14.3 / 第一章*/
function chapterNumbers(line) {
  const out = new Set();
  const cleaned = line.replace(/[–—~～]/g, '-');
  // 「第3、7、8章」这种顿号列表：先整体取出，再逐段解析（否则只认第一个数字）。
  for (const m of cleaned.matchAll(/第\s*([0-9]{1,3}(?:\s*[、,，]\s*[0-9]{1,3})*)\s*章/g)) {
    for (const part of m[1].split(/[、,，]/)) {
      const v = Number(String(part).trim());
      if (v > 0) out.add(v);
    }
  }
  for (const m of cleaned.matchAll(/第\s*([0-9]{1,3})\s*(?:至|到)\s*([0-9]{1,3})\s*章/g)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    for (let i = a; i <= b && i - a < 60; i += 1) out.add(i);
  }
  for (const m of cleaned.matchAll(/第\s*([0-9]{1,3})\s*章\s*(?:至|到)\s*第?\s*([0-9]{1,3})\s*章/g)) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    for (let i = a; i <= b && i - a < 60; i += 1) out.add(i);
  }
  for (const m of cleaned.matchAll(/第\s*([0-9]{1,3})(?:\s*-\s*([0-9]{1,3}))?\s*章/g)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    for (let i = a; i <= b && i - a < 60; i += 1) out.add(i);
  }
  // 中文数字章号：「《中医证候学》第一章 病证概论…」「第十至十二章」。
  // 只认「第…章」，不认「第…节」——节号另有解析，混进来会把「第一至三节」当成第 1–3 章（实测 27 章全空）。
  for (const m of cleaned.matchAll(/第\s*([一二三四五六七八九十]{1,3})\s*至\s*([一二三四五六七八九十]{1,3})\s*章/g)) {
    const a = cn2num(m[1]);
    const b = cn2num(m[2]);
    if (Number.isFinite(a) && Number.isFinite(b)) for (let i = a; i <= b && i - a < 60; i += 1) out.add(i);
  }
  for (const m of cleaned.matchAll(/第\s*([一二三四五六七八九十]{1,3})\s*章/g)) {
    const v = cn2num(m[1]);
    if (Number.isFinite(v) && v > 0) out.add(v);
  }
  // 只写节号不写章号（如「12.1.2（UPLC/Q-TOF-MS）」）时，按节号首段推章号。
  // 例：中药分析 06-gc-ms 引「12.1.2」，旧解析器读不到 12，被判「出处行漏写第12章」。
  if (/第|教材/.test(cleaned)) {
    for (const m of cleaned.matchAll(/(?:^|[^0-9.])([0-9]{1,3})\.[0-9]{1,2}(?:\.[0-9]{1,2})?/g)) {
      const v = Number(m[1]);
      if (v > 0) out.add(v);
    }
  }
  for (const m of cleaned.matchAll(/([0-9]{1,3})\.([0-9]{1,2})\s*-\s*([0-9]{1,3})\.([0-9]{1,2})/g)) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    for (let i = a; i <= b && i - a < 60; i += 1) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

const sourceLine = (doc) => {
  // 出处不止「教材出处」一个键名：全库实测还有 本章引证口径 / 讲义出处 / 母本出处 /
  // 教材口径 / 本章口径 / 底本对应 六种写法（合计 190+ 章），漏掉就等于它们没登记。
  // 冒号也分半角与全角（32 章只写了全角「：」）。
  const m = doc.match(/\*\*(教材出处|本章引证口径|讲义出处|母本出处|教材口径|本章口径|底本对应)[:：]\*\*\s*([^\n]+)/);
  if (m) return m[2].trim();
  // 不少章把出处写在章首表里：| 覆盖教材 | 第 6 章泻下剂 + 第 7 章和解剂 |
  // 键名见过四种：覆盖教材 / 引文出处 / 教材来源 / 教材底章。
  const row = doc.match(/^\|\s*(覆盖教材|引文出处|教材来源|教材底章)\s*\|\s*([^\n]+?)\s*\|\s*$/m);
  return row ? row[2].trim() : '';
};

function buildCourse(dept, slug) {
  const dir = path.join(ROOT, 'departments', dept, slug);
  const cdir = path.join(dir, 'chapters');
  const chapters = fs.readdirSync(cdir).filter((d) => /^\d\d-/.test(d)).sort();
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  // 教材章数以「磁盘上最大的教材章号」为准，meta 的 chaptersWritten 只是章数。
  // 两者在有空号时不同（经络学教材是 1、3…16、18、19、20：18 章但最大章号 20），
  // 用章数当过界线会把「第19章」判成越界，映射直接丢空（实测 1 章）。
  let total = (meta.textbook || {}).chaptersWritten || 0;
  const tbDir = path.join(ROOT, 'textbooks', dept, slug);
  if (fs.existsSync(tbDir)) {
    for (const f of fs.readdirSync(tbDir)) {
      const m = f.match(/^\d+-第(\d+)章-/);
      if (m) total = Math.max(total, Number(m[1]));
    }
  }

  const std = bestStdMap(chapters);
  const rows = [];
  for (const c of chapters) {
    const docPath = path.join(cdir, c, 'docs', 'zh.md');
    if (!fs.existsSync(docPath)) continue;
    const doc = fs.readFileSync(docPath, 'utf8');
    let line = sourceLine(doc);
    let sourceType = line ? 'chapter-header' : '';
    // standards 的章表有两种写法：srcChapters 直接给章号，或只给 units（4.1.2 这类）——
    // 只给 units 的按小节号前缀推章号（177 份里多数是这种，中医护理学 18 章全是）。
    let stdNums = [];
    if (std && std.map[c]) {
      const e = std.map[c];
      // srcChapters 可能是跨书标签（如「组织学与胚胎学第1章」「生理学第2章」），Number() 会变 NaN，
      // 印出来就是「第NaN章」。非数字一律丢弃，退回按 units 前缀推章号。
      if (Array.isArray(e.srcChapters) && e.srcChapters.length) {
        stdNums = e.srcChapters.map((x) => Number(String(x).replace(/[^0-9]/g, ''))).filter((x) => Number.isFinite(x) && x > 0);
      }
      if (!stdNums.length && Array.isArray(e.units) && e.units.length) {
        stdNums = [...new Set(e.units.map((u) => parseInt(String(u).split('.')[0], 10)).filter((x) => x > 0))];
      }
    }
    if (!line && stdNums.length) {
      const nums = stdNums.join('、');
      // 不把 standards/… 路径写进字符串：路径检查会把它当成「本课自称的 standards 目录」，造成误报。
      line = `教材·第${nums}章（chapter-map 的 srcChapters 登记）`;
      sourceType = 'standards-chapter-map';
    }
    // 「计算章，无对应教材章」是合法状态：不是缺口，也不把文中提到的第 24 章算成覆盖。
    // 外源标准（T/CHSA 等）、课程侧延展、明确写「无教材」的章，都不是缺口。
    const noCounterpart = /无对应教材章|无对应底本|无教材|外源|不含教材单元/.test(line);
    const all = noCounterpart ? [] : chapterNumbers(line);
    // 出处行写的章号可能越界（教材只有 6 章却写「第10章」）——单独记，不并进覆盖数。
    const valid = all.filter((n) => n >= 1 && n <= total);
    const over = all.filter((n) => n < 1 || n > total);
    // 章首出处行会覆盖 standards 映射。若出处行漏写了映射里的章号，覆盖会「静默变少」——
    // 这类不是缺口，是登记退步（护理人文沟通、社区护理学都踩过），必须单独报出来。
    const headerDrops = line && stdNums.length ? stdNums.filter((n) => n <= total && !all.includes(n)) : [];
    rows.push({
      chapter: c, textbookChapters: valid, outOfRange: over, noTextbookCounterpart: noCounterpart,
      chars: hanzi(doc), citation: line, sourceType,
      stdMap: sourceType === 'standards-chapter-map' ? std.name : undefined,
      headerDrops,
    });
  }
  const covered = new Set();
  rows.forEach((r) => r.textbookChapters.forEach((n) => covered.add(n)));
  const unmapped = rows
    .filter((r) => r.textbookChapters.length === 0 && !(r.outOfRange || []).length && !r.noTextbookCounterpart)
    .map((r) => r.chapter);
  const outOfRange = rows.filter((r) => (r.outOfRange || []).length)
    .map((r) => ({ chapter: r.chapter, numbers: r.outOfRange, citation: r.citation }));
  const uncovered = [];
  for (let i = 1; i <= total; i += 1) if (!covered.has(i)) uncovered.push(i);
  // 一章都没覆盖到（出处行只给节号、或指的是另一本书）时，「未覆盖 1..N」是假结论，按「未映射」处理。
  if (covered.size === 0) uncovered.length = 0;

  // 判定是「覆盖缺口」还是「未登记」：所有章都没写出处行 → 覆盖不可判，不是缺口。
  // 状态只看「有没有可判的登记」：一章都没登记才是未登记；
  // 全章都是 noCounterpart（外源标准/课程延展）的课单列 no-textbook，未覆盖数按 0 算，不能算成缺口。
  let status = 'mapped';
  const allNoCounterpart = rows.length > 0 && rows.every((r) => r.noTextbookCounterpart);
  const anyCited = rows.some((r) => r.citation || r.noTextbookCounterpart);
  if (allNoCounterpart) {
    status = 'no-textbook';
    uncovered.length = 0;
  } else if (!anyCited) status = 'unregistered';
  else if (uncovered.length || unmapped.length) status = 'partial';

  return {
    subject: `${dept}/${slug}`,
    status,
    source: { citation: '各章 docs/zh.md 的「教材出处」行', chars: '各章 docs/zh.md 的汉字数（逐字统计）' },
    note: 'allowManyToOne：同一教材章可被多个课程章引用；chars 为该章 docs/zh.md 的汉字数。'
      + 'status=unregistered 表示章首无出处行，覆盖不可判，不等于未覆盖。',
    textbookChapters: total,
    chapters: rows,
    coverage: {
      coveredTextbookChapters: [...covered].sort((a, b) => a - b),
      uncoveredTextbookChapters: status === 'unregistered' ? [] : uncovered,
      unmappedCourseChapters: unmapped,
      outOfRangeCitations: outOfRange,
      headerDrops: rows.filter((r) => (r.headerDrops || []).length)
        .map((r) => ({ chapter: r.chapter, missing: r.headerDrops })),
    },
  };
}

const list = [];
for (const dept of fs.readdirSync(path.join(ROOT, 'departments')).sort()) {
  const ddir = path.join(ROOT, 'departments', dept);
  if (!fs.statSync(ddir).isDirectory()) continue;
  for (const slug of fs.readdirSync(ddir).sort()) {
    const cdir = path.join(ddir, slug, 'chapters');
    const mpath = path.join(ddir, slug, 'meta.json');
    if (!fs.existsSync(cdir) || !fs.existsSync(mpath)) continue;
    let map;
    try { map = buildCourse(dept, slug); } catch (e) { continue; }
    if (!map.textbookChapters) continue;

    const target = path.join(ddir, slug, 'chapter-map.json');
    const json = JSON.stringify(map, null, 2) + '\n';
    const stale = !fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== json;
    if (WRITE && stale) fs.writeFileSync(target, json, 'utf8');

    list.push({
      subject: map.subject,
      status: map.status,
      chapters: map.chapters.length,
      total: map.textbookChapters,
      covered: map.coverage.coveredTextbookChapters.length,
      uncovered: map.coverage.uncoveredTextbookChapters,
      unmapped: map.coverage.unmappedCourseChapters.length,
      headerDrops: map.coverage.headerDrops,
      stale,
    });
  }
}

const by = (s) => list.filter((x) => x.status === s);
const unregistered = by('unregistered');
const partial = by('partial');
const mapped = by('mapped');

console.log(`扫描 ${list.length} 门（有章目录且教材章数已登记）`);
console.log(`  · 已登记且覆盖齐全：${mapped.length} 门`);
console.log(`  · 已登记但有未覆盖章：${partial.length} 门，未覆盖 ${partial.reduce((a, x) => a + x.uncovered.length, 0)} 章`);
console.log(`  · 未登记（章首无「教材出处」行，覆盖不可判）：${unregistered.length} 门`);

const drops = list.filter((x) => (x.headerDrops || []).length);
if (drops.length) {
  console.log(`
⚠ 章首出处行漏写了映射里的章号（覆盖会静默变少）：${drops.length} 门`);
  for (const d of drops) {
    for (const h of d.headerDrops) console.log(`   - ${d.subject} ${h.chapter} 缺 第${h.missing.join('、')}章`);
  }
}

if (partial.length) {
  console.log('\n有未覆盖章的课（可核）：');
  console.log('科目                                     课程章/教材章  已覆盖  未覆盖章号');
  for (const s of partial.sort((a, b) => b.uncovered.length - a.uncovered.length)) {
    const nums = s.uncovered.length > 12 ? s.uncovered.slice(0, 12).join(',') + '…' : s.uncovered.join(',');
    console.log(`${s.subject.padEnd(40)} ${String(s.chapters).padStart(3)}/${String(s.total).padStart(3)}      ${String(s.covered).padStart(3)}    ${nums}`);
  }
}

// 缺口台账：每个未覆盖的教材章记一条，附「课程里最像的那一章」作为下一步核对的入口。
function textbookTitles(dept, slug) {
  const td = path.join(ROOT, 'textbooks', dept, slug);
  const out = {};
  if (!fs.existsSync(td)) return out;
  for (const f of fs.readdirSync(td)) {
    const m = f.match(/^\d\d-第(\d+)章-(.+)\.md$/);
    if (m) out[Number(m[1])] = m[2];
  }
  return out;
}

const gaps = [];
for (const item of list.filter((x) => x.uncovered.length)) {
  const [dept, slug] = item.subject.split('/');
  const titles = textbookTitles(dept, slug);
  const cdir = path.join(ROOT, 'departments', dept, slug, 'chapters');
  const docs = {};
  for (const c of fs.readdirSync(cdir)) {
    const f = path.join(cdir, c, 'docs', 'zh.md');
    if (/^\d\d-/.test(c) && fs.existsSync(f)) docs[c] = fs.readFileSync(f, 'utf8');
  }
  for (const n of item.uncovered) {
    const title = titles[n] || '';
    // 底本正文：写新章时要照着它写，不是凭印象写。字数与开头一并记进台账。
    let tbChars = 0;
    let tbExcerpt = '';
    const td = path.join(ROOT, 'textbooks', dept, slug);
    if (fs.existsSync(td)) {
      const prefix = `${String(n).padStart(2, '0')}-第${n}章-`;
      const f = fs.readdirSync(td).find((x) => x.startsWith(prefix));
      if (f) {
        const raw = fs.readFileSync(path.join(td, f), 'utf8')
          .replace(/^#[^\r\n]*[\r\n]/, '')
          .replace(/^>.*$/gm, '')
          .replace(/\s+/g, ' ')
          .trim();
        tbChars = (raw.match(/[一-龥]/g) || []).length;
        tbExcerpt = raw.slice(0, 80);
      }
    }
    const terms = title.split(/[与和及、：:，,]/).filter((w) => w.length >= 2).slice(0, 3);
    let best = null;
    for (const [c, d] of Object.entries(docs)) {
      const hits = terms.reduce((a, w) => a + (d.split(w).length - 1), 0);
      if (hits > 0 && (!best || hits > best.hits)) best = { chapter: c, hits };
    }
    // 分档只按可核的两种信号：课程正文里对该章标题词的字面命中，以及底本章本身有多厚。
    // 命中高＝本课确实在讲这个话题（缺的只是一章）；零命中＋薄章＝可能不属本课范围。
    const hits = best ? best.hits : 0;
    let verdict = '待核';
    let reason = '';
    if (hits >= 5) {
      verdict = '真缺';
      reason = `课程正文提到该章主题 ${hits} 次，但没有一章专门讲它`;
    } else if (hits === 0 && tbChars > 0 && tbChars < 1500) {
      verdict = '范围外';
      reason = `底本该章只有 ${tbChars} 汉字（薄章），课程正文零提及，可能是背景章`;
    } else if (hits === 0) {
      verdict = '待核';
      reason = '课程正文零字面命中，需人读底本章确认是否属本课范围';
    } else {
      verdict = '待核';
      reason = `仅 ${hits} 次字面提及，证据不足`;
    }
    gaps.push({
      subject: item.subject, textbookChapter: n, title,
      nearestCourseChapter: best ? best.chapter : null,
      nearestHits: hits,
      textbookChars: tbChars, textbookExcerpt: tbExcerpt,
      verdict, reason,
    });
  }
}

const summary = {
  generatedBy: 'scripts/build_chapter_map.js',
  why: '判定教材章是否被课程章覆盖；章数差本身不是缺口，未登记也不等于未覆盖',
  courses: list.map(({ stale, ...rest }) => rest),
  gaps,
};
const sumPath = path.join(ROOT, 'data', 'chapter-coverage.json');
if (WRITE) {
  fs.writeFileSync(sumPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log(`\n✓ 写入 chapter-map.json：${list.filter((s) => s.stale).length} 门变更；汇总 data/chapter-coverage.json`);
}
if (CHECK) {
  // 只警告不判红：出处行与映射谁对，得逐门看正文，机器判不了。
  // 但必须每次打印，否则「覆盖静默变少」会像护理人文沟通那样藏几轮。
  if (drops.length) {
    console.warn(`
⚠ 章首出处行比映射少写章号：${drops.length} 门（覆盖被静默减少，需人核）`);
    for (const d of drops) for (const h of d.headerDrops) console.warn(`    ${d.subject} ${h.chapter} 缺 第${h.missing.join('、')}章`);
  }
  const drift = list.filter((s) => s.stale);
  const sumStale = !fs.existsSync(sumPath) || JSON.parse(fs.readFileSync(sumPath, 'utf8')).courses.length !== list.length;
  if (drift.length || sumStale) {
    console.error(`\n✗ chapter-map 与正文漂移：${drift.length} 门（重跑 --write）`);
    drift.slice(0, 10).forEach((s) => console.error(`    ${s.subject}`));
    process.exit(1);
  }
  console.log('\n✓ chapter-map 与正文一致（出处行、章号、字数全部对得上）');
}
