#!/usr/bin/env node
/**
 * scratch/four_layer_audit.js —— 四层对齐度量：底本单元 → 正文 → 习题 → 视频
 *
 * 全部数字从磁盘现算；不使用任何派生 json 的汇总值（chain 只用来解析「单元层」目录名）。
 *
 * 底本解析顺序：
 *   1. standards/<course-slug>/units.json          —— 本科专属
 *   2. standards/<chain.单元层>/units.json          —— 登记在别处
 *   3. 未挂接：在同源候选里找 originFile 与本课学科名有 ≥3 字连续重合的
 *
 * 产物：
 *   data/four-layer-audit.json
 *   docs/四层对齐-按科缺口表.md
 *
 * 用法：node scripts/audit_four_layers.js
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const HAN = /[\u4e00-\u9fff]/g;
const hanzi = (s) => (s.match(HAN) || []).length;
const strip = (s) => String(s || '').replace(/[\s\p{P}]/gu, '');

const chain = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'textbook-chain.json'), 'utf8'));
const chainBySlug = new Map((chain.subjects || []).map((s) => [s.slug, s]));

const artifacts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'video-artifacts.json'), 'utf8'));
const artBySlug = new Map((artifacts.courses || []).map((c) => [c.id.split('/')[1], c]));

// ── 底本索引：扫全部 standards/*/units.json ──────────────────────
const STD = path.join(ROOT, 'standards');
const index = new Map(); // dir → {units, hanzi, chapters, origin}
for (const dir of fs.readdirSync(STD)) {
  const p = path.join(STD, dir, 'units.json');
  if (!fs.existsSync(p)) continue;
  let j;
  try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { continue; }
  const units = j.units || [];
  let han = 0;
  for (const u of units) han += typeof u.hanzi === 'number' ? u.hanzi : hanzi(u.body);
  index.set(dir, {
    units: units.length,
    hanzi: han,
    chapters: (j.chapters || []).length,
    origin: (j.source && j.source.dibenSource && j.source.dibenSource.originFile) || dir,
  });
  // 补源底本：同一目录下的 units-<版本>.json（如 units-邓铁涛第五版.json）单独计数，
  // 与主 units.json 并列展示，不合并——两者的编号体系不同，合并会造出并不存在的单元。
  const extra = fs.readdirSync(path.join(STD, dir)).filter((f) => /^units-.+\.json$/.test(f));
  if (extra.length) {
    let eu = 0, eh = 0;
    for (const f of extra) {
      try {
        const j2 = JSON.parse(fs.readFileSync(path.join(STD, dir, f), 'utf8'));
        const us = j2.units || [];
        eu += us.length;
        for (const u of us) eh += typeof u.hanzi === 'number' ? u.hanzi : hanzi(u.body);
      } catch { /* 坏文件不参与计数 */ }
    }
    const cur = index.get(dir);
    cur.extraUnits = eu;
    cur.extraHanzi = eh;
    cur.extraFiles = extra;
  }
}

/** 最长公共子串长度（用于「同源候选」判断，判据明确、可解释） */
function lcs(a, b) {
  let best = 0;
  const A = [...a];
  const B = [...b];
  const prev = new Array(B.length + 1).fill(0);
  for (let i = 1; i <= A.length; i += 1) {
    const cur = new Array(B.length + 1).fill(0);
    for (let j = 1; j <= B.length; j += 1) {
      if (A[i - 1] === B[j - 1]) {
        cur[j] = prev[j - 1] + 1;
        if (cur[j] > best) best = cur[j];
      }
    }
    for (let j = 0; j <= B.length; j += 1) prev[j] = cur[j];
  }
  return best;
}

const norm = (x) => String(x).replace(/^\d+-/, '').replace(/-xue$/, '').replace(/-xue$/, '');

function resolveUnits(slug, title) {
  if (index.has(slug)) return { ...index.get(slug), via: 'own', dir: slug };
  const c = chainBySlug.get(slug);
  const layer = c && c.单元层 && c.单元层 !== '—' ? c.单元层 : null;
  if (layer && index.has(layer)) return { ...index.get(layer), via: `chain:${layer}`, dir: layer };
  // 目录名与课程 slug 规范化后同名：21-zhongyao-du-li-xue → zhongyao-du-li（standards 里正是这个目录）
  const n = norm(slug);
  for (const [dir, v] of index) {
    if (norm(dir) === n) return { ...v, via: `dir:${dir}`, dir };
  }
  // 显著词元匹配：课程 slug 里 ≥4 字母的词元若出现在底本目录名里即算同源
  // （07-zhongyi-jinshang-xue ↔ gushang-jinshang、11-bingli-shengli-xue ↔ binglishengli）。
  // 排除 huli / zhongyi / xue / jichu 这类通用词，避免「护理」把所有护理课串成同一底本。
  const GENERIC = new Set(['huli', 'zhongyi', 'xue', 'jichu', 'zhongyao', 'linchuang', 'zhenduan',
  'biye', 'sheji', 'lunzhuan', 'shixi', 'shijian']);  // 毕设/轮转/实习的词元太泛，会把互不相干的课串到一起
  const toks = norm(slug).split('-').filter((t) => t.length >= 4 && !GENERIC.has(t));
  let best = null;
  for (const [dir, v] of index) {
    const flat = norm(dir).replace(/-/g, '');
    const hit = toks.filter((t) => flat.includes(t));
    // 单字元命中要求 ≥6 字母（jiwei / xinyao / jinshang / yingxiang 都够长），
    // 否则要两个词元同时命中（bingli+shengli）。一个泛词元不足以认定同源。
    if (!hit.length) continue;
    // 单字元命中：≥6 字母直接认；5 字母只在它位居底本目录名首段时认
    // （jiwei-huli 的首段就是 jiwei；而 zhongyi-guanli-xue 的首段是 zhongyi，不会被 guanli 误配）。
    if (hit.length === 1) {
      const t = hit[0];
      const head = norm(dir).split('-')[0];
      if (t.length < 6 && !(t.length === 5 && head === t)) continue;
    }
    const score = hit.length * 10 + hit.join('').length;
    if (!best || score > best.score) best = { dir, v, score, hit };
  }
  if (best) return { ...best.v, via: `token:${best.dir}`, dir: best.dir };
  // 未挂接：找同源候选（学科名与底本 originFile 有 ≥3 字连续重合）
  const cands = [];
  for (const [dir, v] of index) {
    const n = lcs(title, v.origin.replace(/\.[a-z]+$/i, ''));
    if (n >= 3) cands.push({ dir, origin: v.origin, units: v.units, hanzi: v.hanzi, overlap: n });
  }
  cands.sort((a, b) => b.overlap - a.overlap || b.units - a.units);
  return { units: 0, hanzi: 0, chapters: 0, origin: null, via: 'missing', cands: cands.slice(0, 3) };
}

function docsAndQuiz(sd) {
  const out = {
    chapters: 0, hanzi: 0, quizTotal: 0, byStage: { pre: 0, check: 0, post: 0 },
    grounded: 0, checkTotal: 0, minExplain: null, quizMissing: 0, quizBad: 0,
  };
  const cd = path.join(sd, 'chapters');
  if (!fs.existsSync(cd)) return out;
  for (const slug of fs.readdirSync(cd)) {
    const chDir = path.join(cd, slug);
    if (!fs.statSync(chDir).isDirectory()) continue;
    const docP = path.join(chDir, 'docs', 'zh.md');
    if (!fs.existsSync(docP)) continue;
    const doc = fs.readFileSync(docP, 'utf8');
    out.chapters += 1;
    out.hanzi += hanzi(doc);
    const body = strip(doc);
    const quizP = path.join(chDir, 'quiz.json');
    if (!fs.existsSync(quizP)) { out.quizMissing += 1; continue; }
    let qs;
    try {
      const raw = JSON.parse(fs.readFileSync(quizP, 'utf8'));
      qs = Array.isArray(raw) ? raw : (raw.questions || []);
    } catch { out.quizMissing += 1; continue; }
    for (const q of qs) {
      const opts = q.options || q.choices || [];
      if (opts.length !== 4 || new Set(opts.map(String)).size !== 4) out.quizBad += 1;
      const st = q.stage || q.phase || '?';
      out.quizTotal += 1;
      if (out.byStage[st] != null) out.byStage[st] += 1;
      const ex = hanzi(q.explain || q.explanation || '');
      if (out.minExplain === null || ex < out.minExplain) out.minExplain = ex;
      if (st === 'check') {
        out.checkTotal += 1;
        const a = strip(opts[q.correct ?? q.answer] || '');
        let hit = false;
        for (let i = 0; i + 4 <= a.length && !hit; i += 1) if (body.includes(a.slice(i, i + 4))) hit = true;
        if (hit) out.grounded += 1;
      }
    }
  }
  return out;
}

const rows = [];
for (const dept of fs.readdirSync(path.join(ROOT, 'departments'))) {
  const dp = path.join(ROOT, 'departments', dept);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const slug of fs.readdirSync(dp)) {
    const sd = path.join(dp, slug);
    const chapJson = path.join(sd, 'chapters.json');
    if (!fs.statSync(sd).isDirectory() || !fs.existsSync(chapJson)) continue;
    const meta = JSON.parse(fs.readFileSync(chapJson, 'utf8'));
    const title = meta.title || meta.name
      || (chainBySlug.get(slug) && chainBySlug.get(slug).学科) || slug;
    // 毕设 / 轮转 / 实习这类课按设计就没有独立底本（校内外实践线），不算缺口
    const structural = /(biye-sheji|lunzhuan|shixi|shijian)$/.test(slug);
    const u = resolveUnits(slug, title);
    const dq = docsAndQuiz(sd);
    const art = artBySlug.get(slug);
    const targetCh = (meta.chapters || []).length;
    const rendered = art ? art.rendered : 0;

    const perChHanzi = dq.chapters ? dq.hanzi / dq.chapters : null;
    const ratio = u.hanzi ? dq.hanzi / u.hanzi : null;
    const unitsPerCh = u.units && dq.chapters ? u.units / dq.chapters : null;
    const qPerCh = dq.chapters ? dq.quizTotal / dq.chapters : null;
    const groundRate = dq.checkTotal ? dq.grounded / dq.checkTotal : null;
    const videoRate = targetCh ? rendered / targetCh : null;

    const gaps = [];
    if (u.via === 'missing' && !structural) gaps.push(u.cands && u.cands.length ? `底本未挂接（候选 ${u.cands[0].dir}）` : '底本缺');
    if (dq.chapters < targetCh) gaps.push(`章缺 ${targetCh - dq.chapters}`);
    if (perChHanzi != null && perChHanzi < 2500) gaps.push(`章均 ${Math.round(perChHanzi)} 字`);
    if (qPerCh != null && qPerCh < 5) gaps.push(`题少 ${qPerCh.toFixed(1)}/章`);
    if (groundRate != null && groundRate < 0.8) gaps.push(`接地 ${(groundRate * 100).toFixed(0)}%`);
    if (videoRate != null && videoRate < 1) gaps.push(`视频缺 ${targetCh - rendered}`);

    rows.push({
      dept, slug, title,
      unitDir: u.via, unitResolvedDir: u.dir || null, unitOrigin: u.origin, unitCands: u.cands || null,
      unitExtra: u.extraUnits || 0, unitExtraHanzi: u.extraHanzi || 0, unitExtraFiles: u.extraFiles || null,
      structural,
      units: u.units, unitHanzi: u.hanzi, unitChapters: u.chapters,
      chapters: dq.chapters, targetChapters: targetCh, docHanzi: dq.hanzi,
      quizTotal: dq.quizTotal, byStage: dq.byStage, quizMissing: dq.quizMissing, quizBad: dq.quizBad,
      checkTotal: dq.checkTotal, grounded: dq.grounded, minExplain: dq.minExplain,
      rendered, durationSec: art ? art.durationSec : 0,
      perChHanzi, ratio, unitsPerCh, qPerCh, groundRate, videoRate, gaps,
    });
  }
}

const sev = (r) => {
  let s = 0;
  if (r.unitDir === 'missing' && !r.structural) s += 100;
  if (r.chapters < r.targetChapters) s += (r.targetChapters - r.chapters) * 20;
  if (r.perChHanzi != null && r.perChHanzi < 2500) s += (2500 - r.perChHanzi) / 25;
  if (r.groundRate != null && r.groundRate < 0.8) s += (0.8 - r.groundRate) * 60;
  if (r.videoRate != null && r.videoRate < 1) s += (1 - r.videoRate) * 40;
  if (r.qPerCh != null && r.qPerCh < 5) s += (5 - r.qPerCh) * 6;
  return s;
};
rows.sort((a, b) => sev(b) - sev(a));

const sum = (f) => rows.reduce((a, r) => a + (f(r) || 0), 0);
const T = {
  subjects: rows.length,
  chapters: sum((r) => r.chapters), targetChapters: sum((r) => r.targetChapters),
  units: sum((r) => r.units), unitHanzi: sum((r) => r.unitHanzi), docHanzi: sum((r) => r.docHanzi),
  quizTotal: sum((r) => r.quizTotal), quizBad: sum((r) => r.quizBad), quizMissing: sum((r) => r.quizMissing),
  checkTotal: sum((r) => r.checkTotal), grounded: sum((r) => r.grounded),
  rendered: sum((r) => r.rendered), durationSec: sum((r) => r.durationSec),
  noUnits: rows.filter((r) => r.unitDir === 'missing' && !r.structural && (!r.unitCands || !r.unitCands.length)).length,
  unlinked: rows.filter((r) => r.unitDir === 'missing' && !r.structural && r.unitCands && r.unitCands.length).length,
  structural: rows.filter((r) => r.structural).length,
  thin: rows.filter((r) => r.perChHanzi != null && r.perChHanzi < 2500).length,
  lowQuiz: rows.filter((r) => r.qPerCh != null && r.qPerCh < 5).length,
  lowGround: rows.filter((r) => r.groundRate != null && r.groundRate < 0.8).length,
  videoGap: rows.filter((r) => r.videoRate != null && r.videoRate < 1).length,
};

fs.writeFileSync(path.join(ROOT, 'data', 'four-layer-audit.json'),
  JSON.stringify({ $generated: 'node scripts/audit_four_layers.js', totals: T, rows }, null, 1) + '\n');

// ── 人读表 ────────────────────────────────────────────────
const pc = (x) => (x == null ? '—' : `${(x * 100).toFixed(0)}%`);
const L = [];
L.push('# 四层对齐 · 按科缺口表');
L.push('');
L.push('> 生成：`node scripts/audit_four_layers.js`。四层全部由磁盘现算：');
L.push('> 底本 = `standards/<dir>/units.json`（或 `data/textbook-chain.json` 登记的 `单元层`）；');
L.push('> 正文 = `departments/<dept>/<slug>/chapters/*/docs/zh.md`；习题 = 同目录 `quiz.json`；');
L.push('> 视频 = `data/video-artifacts.json` 的逐章成片记录。');
L.push('');
L.push('## 总账');
L.push('');
L.push('| 层 | 量 | 说明 |');
L.push('|---|---:|---|');
L.push(`| 底本单元 | ${T.units.toLocaleString()} | ${T.unitHanzi.toLocaleString()} 汉字 · 挂接 ${T.subjects} 门（其中 ${T.structural} 门毕设/轮转按设计无独立底本） |`);

const extraUnits = sum((r) => r.unitExtra);
const extraHanzi = sum((r) => r.unitExtraHanzi);
if (extraUnits) {
  L.push(`| 补源底本 | ${extraUnits.toLocaleString()} | ${extraHanzi.toLocaleString()} 汉字 · ${rows.filter((r) => r.unitExtra).length} 门有第二底本（编号体系不同，不与主底本合并计数） |`);
}L.push(`| 正文 | ${T.docHanzi.toLocaleString()} 汉字 | ${T.chapters}/${T.targetChapters} 章 · 章均 ${Math.round(T.docHanzi / T.chapters)} 字 |`);
L.push(`| 习题 | ${T.quizTotal.toLocaleString()} 题 | 章均 ${(T.quizTotal / T.chapters).toFixed(1)} 题 · 选项不合格 ${T.quizBad} 题 · 接地 ${T.grounded}/${T.checkTotal}（${((T.grounded / T.checkTotal) * 100).toFixed(1)}%） |`);
L.push(`| 视频 | ${T.rendered}/${T.chapters} 章成片 | ${(T.durationSec / 3600).toFixed(1)} 小时 |`);
L.push('');
L.push('## 缺口汇总');
L.push('');
L.push('| 缺口 | 判据 | 门数 | 涉及 |');
L.push('|---|---|---:|---|');
L.push(`| 底本完全缺 | 无专属 units，且无同源候选 | ${T.noUnits} | 需补源 |`);
L.push(`| 底本未挂接 | 有同源候选但未登记到本科 | ${T.unlinked} | 挂接即可 |`);
L.push(`| 正文偏薄 | 章均 < 2500 汉字 | ${T.thin} | 补写 |`);
L.push(`| 习题偏少 | 平均 < 5 题/章 | ${T.lowQuiz} | 补题 |`);
L.push(`| 接地偏低 | check 题接地 < 80% | ${T.lowGround} | 改题 |`);
L.push(`| 视频缺 | 成片章 < 目标章 | ${T.videoGap} | 重渲 |`);
L.push('');
// 按院系汇总
const byDept = new Map();
for (const r of rows) {
  const d = byDept.get(r.dept) || { dept: r.dept, subjects: 0, chapters: 0, target: 0, docHanzi: 0, units: 0, quiz: 0, grounded: 0, check: 0, rendered: 0, gaps: 0 };
  d.subjects += 1; d.chapters += r.chapters; d.target += r.targetChapters;
  d.docHanzi += r.docHanzi; d.units += r.units; d.quiz += r.quizTotal;
  d.grounded += r.grounded; d.check += r.checkTotal; d.rendered += r.rendered;
  if (r.gaps.length) d.gaps += 1;
  byDept.set(r.dept, d);
}
// 分布：压缩比与密度的分位，以及需要人工判断的离群门
const med = (xs) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length / 2)]; };
const qtl = (xs, p) => { const a = [...xs].sort((x, y) => x - y); return a[Math.floor(a.length * p)]; };
const ratios = rows.filter((r) => r.ratio != null).map((r) => r.ratio);
const upc = rows.filter((r) => r.unitsPerCh != null).map((r) => r.unitsPerCh);
const qpc = rows.map((r) => r.qPerCh).filter((x) => x != null);
// 结构性课程（毕设/轮转/实习）的底本比对无意义，一律排除出离群统计
const ratioRows = rows.filter((r) => !r.structural && r.ratio != null && r.unitHanzi >= 5000);
const fat = ratioRows.filter((r) => r.ratio > 3).sort((a, b) => b.ratio - a.ratio);
const thinRatio = ratioRows.filter((r) => r.ratio < 0.15).sort((a, b) => a.ratio - b.ratio);
// 底本过薄：整本底本不到 5000 汉字，撑不起一门课的四层
const thinUnits = rows.filter((r) => !r.structural && r.units > 0 && r.unitHanzi < 5000)
  .sort((a, b) => a.unitHanzi - b.unitHanzi);
// 同源共用：多门课挂在同一个底本目录上
const share = new Map();
for (const r of rows) if (r.unitResolvedDir) share.set(r.unitResolvedDir, (share.get(r.unitResolvedDir) || 0) + 1);
const shared = [...share.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);

L.push('## 分布与离群');
L.push('');
L.push('| 指标 | p10 | 中位 | p90 | 判读 |');
L.push('|---|---:|---:|---:|---|');
L.push(`| 压缩比（正文汉字 / 底本汉字） | ${qtl(ratios, 0.1).toFixed(2)} | ${med(ratios).toFixed(2)} | ${qtl(ratios, 0.9).toFixed(2)} | 只统计「底本 ≥5000 汉字且非毕设/轮转」的 ${ratioRows.length} 门；<0.5 多为整本教材压成 10 章，>3 说明正文写了底本没有的内容，需逐章核 |`);
L.push(`| 单元/章 | ${qtl(upc, 0.1).toFixed(1)} | ${med(upc).toFixed(1)} | ${qtl(upc, 0.9).toFixed(1)} | 底本颗粒度：同一章对应多少底本单元 |`);
L.push(`| 题/章 | ${qtl(qpc, 0.1).toFixed(1)} | ${med(qpc).toFixed(1)} | ${qtl(qpc, 0.9).toFixed(1)} | 直接决定练习密度是否均匀 |`);
L.push('');
if (thinUnits.length) {
  L.push(`### 底本过薄（整本 < 5000 汉字，${thinUnits.length} 门）`);
  L.push('');
  L.push('底本本身太小，四层对齐无从谈起——这类门要么补源，要么按「专题课」重定规模。');
  L.push('');
  L.push('| 学科 | 底本目录 | 单元 | 底本汉字 | 正文汉字 | 章 |');
  L.push('|---|---|---:|---:|---:|---:|');
  for (const r of thinUnits.slice(0, 20)) L.push(`| ${r.dept} / ${r.title} | ${r.unitResolvedDir} | ${r.units} | ${r.unitHanzi.toLocaleString()} | ${r.docHanzi.toLocaleString()} | ${r.chapters} |`);
  L.push('');
}
if (shared.length) {
  L.push(`### 同源共用底本（${shared.length} 个目录被多门课共用）`);
  L.push('');
  L.push('一门课的底本被多门课共用通常是合理的（同一本教材分科讲授），但它意味着「章的边界」不来自底本，需要各自核对是否讲全。');
  L.push('');
  L.push('| 底本目录 | 共用门数 |');
  L.push('|---|---:|');
  for (const [dir, n] of shared.slice(0, 12)) L.push(`| ${dir} | ${n} |`);
  L.push('');
}
if (fat.length) {
  L.push(`### 正文显著超出底本（压缩比 > 3，${fat.length} 门）`);
  L.push('');
  L.push('这些课的正文比底本还长 3 倍以上。可能是有意扩写（讲义/案例），也可能是正文跑了题——门只看得出量，看不出内容，需人工抽读。');
  L.push('');
  L.push('| 学科 | 压缩比 | 底本汉字 | 正文汉字 | 章 |');
  L.push('|---|---:|---:|---:|---:|');
  for (const r of fat.slice(0, 15)) L.push(`| ${r.dept} / ${r.title} | ${r.ratio.toFixed(2)} | ${r.unitHanzi.toLocaleString()} | ${r.docHanzi.toLocaleString()} | ${r.chapters} |`);
  L.push('');
}
if (thinRatio.length) {
  L.push(`### 正文远少于底本（压缩比 < 0.15，${thinRatio.length} 门）`);
  L.push('');
  L.push('| 学科 | 压缩比 | 底本汉字 | 正文汉字 | 章 |');
  L.push('|---|---:|---:|---:|---:|');
  for (const r of thinRatio.slice(0, 15)) L.push(`| ${r.dept} / ${r.title} | ${r.ratio.toFixed(2)} | ${r.unitHanzi.toLocaleString()} | ${r.docHanzi.toLocaleString()} | ${r.chapters} |`);
  L.push('');
}
L.push('## 按院系汇总');
L.push('');
L.push('| 院系 | 学科 | 章 | 底本单元 | 正文汉字 | 章均 | 题/章 | 接地 | 成片 | 有缺口的门 |');
L.push('|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const d of [...byDept.values()].sort((a, b) => a.dept.localeCompare(b.dept))) {
  L.push(`| ${d.dept} | ${d.subjects} | ${d.chapters}/${d.target} | ${d.units} | ${(d.docHanzi / 10000).toFixed(0)} 万 | ${Math.round(d.docHanzi / d.chapters)} | ${(d.quiz / d.chapters).toFixed(1)} | ${d.check ? ((d.grounded / d.check) * 100).toFixed(0) + '%' : '—'} | ${d.rendered}/${d.chapters} | ${d.gaps} |`);
}
L.push('');
L.push('## 按科明细（缺口严重度降序）');
L.push('');
L.push('| # | 院系 | 学科 | 底本挂接 | 底本单元 | 补源单元 | 底本汉字 | 单元/章 | 章 | 正文汉字 | 章均 | 压缩比 | 题/章 | 接地 | 成片 | 缺口 |');
L.push('|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
rows.forEach((r, i) => {
  const via = r.structural ? '结构性无' : (r.unitDir === 'missing' ? '缺' : (r.unitResolvedDir || r.unitDir));
  L.push(`| ${i + 1} | ${r.dept} | ${r.title} | ${via} | ${r.units} | ${r.unitExtra || '—'} | ${(r.unitHanzi / 1000).toFixed(1)}k | ${r.unitsPerCh == null ? '—' : r.unitsPerCh.toFixed(1)} | ${r.chapters} | ${(r.docHanzi / 1000).toFixed(1)}k | ${r.perChHanzi == null ? '—' : Math.round(r.perChHanzi)} | ${r.ratio == null ? '—' : r.ratio.toFixed(2)} | ${r.qPerCh == null ? '—' : r.qPerCh.toFixed(1)} | ${pc(r.groundRate)} | ${r.rendered}/${r.targetChapters} | ${r.gaps.join('、') || '—'} |`);
});
L.push('');
fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs', '四层对齐-按科缺口表.md'), L.join('\n'));

console.log(`学科 ${T.subjects} · 章 ${T.chapters}/${T.targetChapters} · 单元 ${T.units} · 正文 ${T.docHanzi} 汉字 · 题 ${T.quizTotal} · 成片 ${T.rendered}`);
console.log(`缺口：底本全缺 ${T.noUnits} · 未挂接 ${T.unlinked} · 正文薄 ${T.thin} · 题少 ${T.lowQuiz} · 接地低 ${T.lowGround} · 视频缺 ${T.videoGap}`);
console.log('\n最严重 10 门：');
for (const r of rows.slice(0, 10)) console.log(`  ${r.dept}/${r.slug} ${r.title} → ${r.gaps.join('、') || '—'}`);
