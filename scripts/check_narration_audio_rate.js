#!/usr/bin/env node
/**
 * scripts/check_narration_audio_rate.js —— 旁白口播速度体检（W2：旧音频错配的硬探测器）
 *
 *   node scripts/check_narration_audio_rate.js                 # 全库摘要 + 前 15 门
 *   node scripts/check_narration_audio_rate.js --json=<file>   # 写可疑章清单（批量重渲染的队列）
 *   node scripts/check_narration_audio_rate.js --check         # 有可疑章就 exit 1（预留 gate，暂未接 CI）
 *   node scripts/check_narration_audio_rate.js --chapter <dept>/<subject>/<chapter>   # 单章体检
 *
 * 判据：章级「汉字数 ÷ audioMeasuredSeconds > 8」，**或任一段**（汉字数≥20）「段字数 ÷ audioSeconds > 8.5 或时长缺失」= 可疑章。
 * 这是 2026-12-22 查出的 W2 根因的量化面：synthesize_narration 旧规则遇到「没有 .txt.sha1 旁注的旧音频」
 * 会跳过并顺手补写**新文字**的旁注 → 旧音频被「洗白」，之后文字再改也不会重合成。
 * 全库 2173 章里有 937 章 >8 字/秒（缺 269 小时旁白时长）。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const COURSES = path.join(ROOT, 'platform', 'courses');
const THRESHOLD = 8;
const SEG_THRESHOLD = 8.5;
const argv = process.argv.slice(2);
const jsonArg = argv.find((a) => a.startsWith('--json='));
const JSON_OUT = jsonArg ? jsonArg.slice(7) : null;
const CHECK = argv.includes('--check');
const chIdx = argv.indexOf('--chapter');
const ONE = chIdx >= 0 ? argv[chIdx + 1] : null;

const chars = (s) => String(s || '').replace(/\s+/g, '').length;

function inspectChapter(dept, subject, chapter) {
  const p = path.join(COURSES, dept, subject, chapter, 'narration', 'lesson.json');
  if (!fs.existsSync(p)) return null;
  let j;
  try { j = JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
  const segs = j.segments || [];
  const totalChars = segs.reduce((a, s) => a + chars(s.spoken || s.text), 0);
  const totalAudio = Number(j.audioMeasuredSeconds || 0);
  const segProblems = [];
  for (const s of segs) {
    const c = chars(s.spoken || s.text);
    const d = Number(s.audioSeconds || 0);
    const rate = d > 0 ? c / d : Infinity;
    if (c >= 20 && (d <= 0 || rate > SEG_THRESHOLD)) {
      segProblems.push({ n: s.n, role: s.role, chars: c, audioSeconds: d || null, rate: Number.isFinite(rate) ? Number(rate.toFixed(1)) : null });
    }
  }
  const chapterRate = totalAudio > 0 ? totalChars / totalAudio : Infinity;
  // 章级判据（>8 字/秒或时长缺失）之外，**段级坏段也定罪**（≥20 字的段 >8.5 字/秒或时长缺失）：
  // 2026-12-28 实测 1208 章「章均 3–8 但单段 11–287 字/秒」——章均被同章其他段拉平，
  // 只看章级会漏掉 2899 个坏段（≈105 小时旁白缺失）。段级 8.5 避免把短段标点/数字当坏段。
  const suspect = !Number.isFinite(chapterRate) || chapterRate > THRESHOLD || segProblems.length > 0;
  return {
    key: `${dept}/${subject}/${chapter}`,
    dept, subject, chapter,
    segments: segs.length,
    chars: totalChars,
    audioSeconds: totalAudio || null,
    rate: Number.isFinite(chapterRate) ? Number(chapterRate.toFixed(2)) : null,
    suspect,
    badSegments: segProblems,
  };
}

if (ONE) {
  const [dept, subject, chapter] = ONE.split('/');
  const r = inspectChapter(dept, subject, chapter);
  if (!r) { console.error(`找不到 ${ONE}`); process.exit(2); }
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.suspect ? 1 : 0);
}

const rows = [];
for (const dept of fs.readdirSync(COURSES).sort()) {
  const dp = path.join(COURSES, dept);
  if (!fs.statSync(dp).isDirectory()) continue;
  for (const subject of fs.readdirSync(dp).sort()) {
    const sp = path.join(dp, subject);
    if (!fs.statSync(sp).isDirectory()) continue;
    for (const chapter of fs.readdirSync(sp).sort()) {
      if (!/^\d/.test(chapter)) continue;
      const r = inspectChapter(dept, subject, chapter);
      if (r) rows.push(r);
    }
  }
}

const suspects = rows.filter((r) => r.suspect);
const buckets = { gt8: 0, '6-8': 0, '3-6': 0, lt3: 0 };
for (const r of rows) {
  if (r.rate == null) { buckets.gt8 += 1; continue; }
  if (r.rate > 8) buckets.gt8 += 1;
  else if (r.rate > 6) buckets['6-8'] += 1;
  else if (r.rate >= 3) buckets['3-6'] += 1;
  else buckets.lt3 += 1;
}
const missingHours = suspects.reduce((a, r) => a + Math.max(0, r.chars / 4.5 - (r.audioSeconds || 0)), 0) / 3600;

console.log(`全库 ${rows.length} 章 · 分桶 ${JSON.stringify(buckets)} · 正常（3–6 字/秒）${buckets['3-6']} 章`);
console.log(`异常（章级 >${THRESHOLD} 字/秒或音频缺失）${suspects.length} 章 · 按 4.5 字/秒估算缺旁白 ≈ ${missingHours.toFixed(1)} 小时`);
const byCourse = new Map();
for (const r of suspects) {
  const k = `${r.dept}/${r.subject}`;
  byCourse.set(k, (byCourse.get(k) || 0) + 1);
}
console.log('异常最多的 15 门：');
for (const [k, n] of [...byCourse.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(`  ${k.padEnd(44)} ${n} 章`);

if (JSON_OUT) {
  const out = {
    generatedBy: 'scripts/check_narration_audio_rate.js',
    threshold: THRESHOLD,
    scanned: rows.length,
    buckets,
    suspectCount: suspects.length,
    missingHoursEstimate: Number(missingHours.toFixed(1)),
    chapters: suspects.map((r) => ({ key: r.key, rate: r.rate, chars: r.chars, audioSeconds: r.audioSeconds })),
  };
  fs.writeFileSync(path.join(ROOT, JSON_OUT), JSON.stringify(out, null, 1) + '\n', 'utf8');
  console.log(`已写 ${JSON_OUT}（${out.chapters.length} 章）`);
}
if (CHECK) process.exit(suspects.length > 0 ? 1 : 0);
