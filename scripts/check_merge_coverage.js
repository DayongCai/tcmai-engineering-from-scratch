#!/usr/bin/env node
/**
 * 合章覆盖核验：一章挂多教材章（合章）时，多出来的那几章到底有没有被讲。
 *
 *   node scripts/check_merge_coverage.js            # 打印人读清单
 *   node scripts/check_merge_coverage.js --write    # 写 data/merge-coverage.json
 *   node scripts/check_merge_coverage.js --check    # 门：hollow 必须有签字
 *
 * 判据（两档词形，避免「整词命中」把同义改写判成缺失）：
 *   粗词：教材章题按 与/和/的/·/、/＋ 切出的整段（如「组织结构」「继续教育」）
 *   细词：每段末二字、末三字（如「组织管理」→「管理」）
 *
 *   hollow = 粗细都 0 命中 —— 多半真没讲，必须有 verdict
 *   weak   = 粗 0、细有 —— 词形被改写，自动放行，记进台账供人抽查
 *   ok     = 粗有命中
 *
 * 人工判定存 data/merge-review.json：
 *   { "rows": [ { "key": "<subject>|<slug>|<ch>", "verdict": "covered|filled|out-of-scope", "note": "证据" } ] }
 * 门只强制「hollow 有签字」，不替人判断语义——与 reuse-review 同一套规矩。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const STORE = path.join(ROOT, 'data', 'merge-coverage.json');
const REVIEW = path.join(ROOT, 'data', 'merge-review.json');
const STOP = new Set(['要求', '类别', '特点', '基本', '原理', '管理', '基础']);

const listDirs = (p) => (fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : []);

const courses = [];
for (const dept of listDirs(path.join(ROOT, 'departments'))) {
  for (const subj of listDirs(path.join(ROOT, 'departments', dept))) courses.push({ dept, subj, rel: `${dept}/${subj}` });
}

const findCourse = (std) => courses.filter((c) => c.subj.endsWith(std));

function textbookTitles(rel) {
  const dir = path.join(ROOT, 'textbooks', ...rel.split('/'));
  const out = new Map();
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    const m = f.match(/^\d{2}-第(\d+)章-(.+)\.md$/);
    if (m) out.set(Number(m[1]), m[2]);
  }
  return out;
}

function tokens(title) {
  const t = title.replace(/[（）()《》「」“”]/g, '');
  const segs = t.split(/[与和的·、＋/+]/).filter((x) => x.length >= 2);
  const coarse = new Set();
  const fine = new Set();
  for (const s of segs) {
    coarse.add(s);
    if (s.length >= 3) {
      fine.add(s.slice(-2));
      fine.add(s.slice(-3));
    }
  }
  return {
    coarse: [...coarse].filter((x) => !STOP.has(x)),
    fine: [...fine].filter((x) => !STOP.has(x)),
  };
}

const count = (text, words) => words.reduce((a, w) => a + text.split(w).length - 1, 0);

function collect() {
  const rows = [];
  const stdRoot = path.join(ROOT, 'standards');
  for (const std of listDirs(stdRoot)) {
    const mp = path.join(stdRoot, std, 'chapter-map.json');
    if (!fs.existsSync(mp)) continue;
    let map;
    try {
      map = JSON.parse(fs.readFileSync(mp, 'utf8'));
    } catch {
      continue;
    }
    const chapters = map.chapters;
    if (!chapters || typeof chapters !== 'object' || Array.isArray(chapters)) continue;
    const hits = findCourse(std);
    if (hits.length !== 1) continue; // 对不上课程就跳过，不猜
    const course = hits[0];
    const titles = textbookTitles(course.rel);
    for (const [slug, entry] of Object.entries(chapters)) {
      const src = entry && entry.srcChapters;
      if (!Array.isArray(src) || src.length < 2) continue;
      const doc = path.join(ROOT, 'departments', ...course.rel.split('/'), 'chapters', slug, 'docs', 'zh.md');
      if (!fs.existsSync(doc)) continue;
      const text = fs.readFileSync(doc, 'utf8');
      for (const ch of src.slice(1)) {
        const title = titles.get(ch);
        if (!title) continue;
        const { coarse, fine } = tokens(title);
        if (!coarse.length) continue;
        const cHits = count(text, coarse);
        const fHits = count(text, fine);
        const status = cHits > 0 ? 'ok' : fHits > 0 ? 'weak' : 'hollow';
        rows.push({
          key: `${course.rel}|${slug}|${ch}`,
          subject: course.rel,
          slug,
          textbookChapter: ch,
          title,
          coarse,
          fine,
          coarseHits: cHits,
          fineHits: fHits,
          status,
        });
      }
    }
  }
  rows.sort((a, b) => (a.status === b.status ? a.key.localeCompare(b.key) : a.status === 'hollow' ? -1 : 1));
  return rows;
}

function review() {
  if (!fs.existsSync(REVIEW)) return new Map();
  const j = JSON.parse(fs.readFileSync(REVIEW, 'utf8'));
  return new Map((j.rows || []).map((r) => [r.key, r]));
}

function main() {
  const rows = collect();
  const rev = review();
  const by = { hollow: 0, weak: 0, ok: 0 };
  for (const r of rows) by[r.status] += 1;
  const unsigned = rows.filter((r) => r.status === 'hollow' && !rev.has(r.key));

  if (process.argv.includes('--write')) {
    fs.writeFileSync(
      STORE,
      JSON.stringify({ generatedBy: 'scripts/check_merge_coverage.js', rows, summary: by }, null, 2) + '\n'
    );
    console.log(`→ data/merge-coverage.json（${rows.length} 条合章：hollow ${by.hollow} / weak ${by.weak} / ok ${by.ok}）`);
  }

  if (process.argv.includes('--check')) {
    if (unsigned.length) {
      console.log(`✗ 合章空挂未签字：${unsigned.length} 处`);
      for (const r of unsigned) console.log(`   - ${r.subject} ${r.slug} 第${r.textbookChapter}章「${r.title}」（粗 ${r.coarseHits} / 细 ${r.fineHits}）`);
      console.log('   修法：补正文，或在 data/merge-review.json 写 verdict（covered/filled/out-of-scope）+ note 证据');
      process.exit(1);
    }
    console.log(`✓ 合章覆盖已核（${rows.length} 条：hollow ${by.hollow} 全部有签字 / weak ${by.weak} / ok ${by.ok}）`);
    return;
  }

  for (const r of rows.filter((x) => x.status !== 'ok')) {
    const v = rev.get(r.key);
    console.log(`[${r.status}] ${r.subject} ${r.slug} 第${r.textbookChapter}章「${r.title}」 粗 ${r.coarseHits} / 细 ${r.fineHits}${v ? ` ← ${v.verdict}` : ''}`);
  }
  console.log(`合计 ${rows.length} 条：hollow ${by.hollow} / weak ${by.weak} / ok ${by.ok}`);
}

main();
