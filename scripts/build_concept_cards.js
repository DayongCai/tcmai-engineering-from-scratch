#!/usr/bin/env node
/**
 * build_concept_cards.js —— 概念卡（把证候词典变成可练的卡）
 *
 * 为什么要这张卡：学生背不下 291 证 / 1,866 候，但真正卡住他们的是「见到病人想不起这四个字」。
 * 卡的作用是把「名词 → 一句原文定义 → 一段原文症状 → 归到哪门课哪一章」压成一屏。
 *
 * 三条硬纪律（都由 --check 把关）：
 *   1. 定义句必须逐字出现在 standards/zhenghou-cidian/方症索引.json 的「治法首句」里；
 *   2. 症状段必须逐字出现在同一条的「方症首段」里；
 *   3. 课程落点只在课程正文里逐字命中候名/方名时才写，命中不了就留空——不猜。
 *
 * 两类卡分开标注：
 *   quote（候卡）—— 全部是引文，可回查底本页码；
 *   index（证卡）—— 只做聚合（病种、常用方、所属课程），不含新论断。
 *
 * 用法：node scripts/build_concept_cards.js [--check]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_JSON = path.join(ROOT, 'data', 'concept-cards.json');
const OUT_HTML = path.join(ROOT, 'site', 'concept-cards.html');
const CHECK = process.argv.includes('--check');

const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } };
const CD = path.join(ROOT, 'standards', 'zhenghou-cidian');
const IDX = readJson(path.join(CD, '方症索引.json'), { 条目: [] }).条目 || [];
const LIB = readJson(path.join(ROOT, 'standards', 'zhenghou', '证候库.json'), { zheng: [] }).zheng || [];

// 课程正文索引：只在需要时按需读，避免 2100 份全载
const docCache = new Map();
function chapters(dept, subject) {
  const key = dept + '/' + subject;
  if (docCache.has(key)) return docCache.get(key);
  const base = path.join(ROOT, 'departments', dept, subject, 'chapters');
  const list = [];
  if (fs.existsSync(base)) {
    for (const n of fs.readdirSync(base).filter((x) => /^\d+-/.test(x)).sort()) {
      const p = path.join(base, n, 'docs', 'zh.md');
      if (fs.existsSync(p)) list.push({ chapter: parseInt(n.split('-')[0], 10), dir: n, text: fs.readFileSync(p, 'utf8') });
    }
  }
  docCache.set(key, list);
  return list;
}

// 课程侧索引：dept/subject 列表（来自证候库的 courses 字段用 fuke/waike 这类简称，需要映射）
const COURSE_MAP = [];
for (const d of fs.readdirSync(path.join(ROOT, 'departments')).filter((x) => /^\d\d-/.test(x))) {
  for (const s of fs.readdirSync(path.join(ROOT, 'departments', d)).filter((x) => /^\d\d-/.test(x))) {
    COURSE_MAP.push({ dept: d, subject: s });
  }
}

const HAN = (s) => (String(s).match(/[\u4e00-\u9fa5]/g) || []).length;

// ── 候卡（引文） ────────────────────────────────────────────
const PROMPTS = [
  (t) => `「${t}」这四个字，病人会先用哪句话说出来？——先让他说，再对照症状段找对应。`,
  (t) => `把「${t}」拆成位与性两行：病位在哪（脏腑/经络/表里），病性是什么（寒热虚实）？拆不出就说明还没读懂。`,
  (t) => `同一条症状段里，哪一项是「必须有」、哪一项是「有则更支持」？举反例：缺了它这还算「${t}」吗？`,
];

function pickCourse(card, needles) {
  // 在课程正文里找逐字命中；只收第一处，且必须真命中
  for (const c of COURSE_MAP) {
    for (const ch of chapters(c.dept, c.subject)) {
      for (const nd of needles) {
        if (nd && ch.text.includes(nd)) return { dept: c.dept, subject: c.subject, chapter: ch.chapter, hit: nd };
      }
    }
  }
  return null;
}

const houCards = [];
for (const e of IDX) {
  const def = String(e['治法首句'] || '').trim();
  let syn = String(e['方症首段'] || '').trim();
  if (!def || !syn) continue;
  // 底本「方症首段」前面常带页眉与序号（如「1.清湿热…」或「·644·」），
  // 从「症：」起截更可读；截取后仍是原文子串，--check 照旧成立。
  const at = syn.indexOf('症：');
  if (at > 0 && at < 40) syn = syn.slice(at);
  const cut = syn.length > 220 ? syn.slice(0, 220) : syn;
  // 另有「视图」字段：去掉页眉页码标记（·644·）与序号，仅为好读；原文仍在 syndrome，门只查原文
  const view = syn.replace(/·\s*\d+\s*·/g, '').replace(/^\d+[.、]/, '').replace(/\s+/g, ' ').trim().slice(0, 200);
  // 症状段截断必须落在原文前缀上（保证 --check 的逐字包含关系仍成立）
  const place = pickCourse(e, [e.name, e['方名']]);
  houCards.push({
    id: e.code, kind: 'quote', level: '候', name: e.name,
    fang: e['方名'] || null, multi: !!e['一方多方'],
    definition: def, syndrome: cut, syndromeView: view,
    source: { file: 'standards/zhenghou-cidian/方症索引.json', entry: e.code, printed: e.printed, src: e.src },
    course: place,
    prompts: PROMPTS.map((f) => f(e.name)),
  });
}

// ── 证卡（索引） ────────────────────────────────────────────
const zhengCards = LIB.map((z) => ({
  id: 'Z-' + z.name, kind: 'index', level: '证', name: z.name, family: z.family,
  diseases: z.diseases || [], fang: z.fang || [], courses: z.courses || [], chapters: z.chapters || [],
  source: { file: 'standards/zhenghou/证候库.json', derived: '跨课程派生底本（本库无母本工作簿）' },
  prompts: PROMPTS.map((f) => f(z.name)),
}));

const cards = [...zhengCards, ...houCards];
const withCourse = houCards.filter((c) => c.course).length;
const payload = {
  generated: 'node scripts/build_concept_cards.js',
  counts: {
    total: cards.length, zheng: zhengCards.length, hou: houCards.length,
    houWithCourse: withCourse, houWithFang: houCards.filter((c) => c.fang).length,
    hanzi: cards.reduce((s, c) => s + HAN(c.definition + c.syndrome), 0),
  },
  policy: {
    quote: 'definition 与 syndrome 逐字取自同一底本条目，截断只取前缀',
    index: '证卡只做聚合（病种/常用方/课程），不含新论断',
    course: 'course 只在课程正文逐字命中候名或方名时写入，否则为 null',
  },
  cards,
};

function renderHtml(data) {
  const json = JSON.stringify(data);
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>概念卡 · 证候与证</title>
<style>
  :root{--bg:#0d0a07;--card:#1a1610;--line:#2a2218;--fg:#e8e0d2;--dim:#9c9184;--acc:#c9a227}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--fg);font-family:"Noto Serif SC","Songti SC",SimSun,serif;line-height:1.75}
  header{padding:28px 24px 12px;border-bottom:1px solid var(--line)}
  h1{margin:0 0 6px;font-size:22px;letter-spacing:.04em}
  .meta{color:var(--dim);font-size:13px}
  .bar{display:flex;gap:10px;flex-wrap:wrap;padding:14px 24px;position:sticky;top:0;background:rgba(13,10,7,.94);border-bottom:1px solid var(--line);z-index:2}
  input,select{background:var(--card);border:1px solid var(--line);color:var(--fg);padding:8px 10px;border-radius:6px;font:inherit;font-size:14px}
  input{flex:1;min-width:220px}
  main{padding:20px 24px 60px;display:grid;gap:16px;grid-template-columns:repeat(auto-fill,minmax(320px,1fr))}
  .card{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px 18px}
  .card h2{margin:0 0 8px;font-size:17px}
  .tag{display:inline-block;font-size:11px;color:var(--dim);border:1px solid var(--line);border-radius:99px;padding:1px 8px;margin-left:6px;vertical-align:2px}
  .q{border-left:2px solid var(--acc);padding-left:10px;margin:10px 0;color:#d9cfbc;font-size:14px}
  .lbl{color:var(--acc);font-size:12px;letter-spacing:.08em}
  .src{color:var(--dim);font-size:12px;margin-top:10px}
  details{margin-top:8px}summary{cursor:pointer;color:var(--dim);font-size:13px}
  ol{margin:8px 0 0 18px;padding:0;color:#cfc4b2;font-size:13px}
  .empty{color:var(--dim);padding:40px}
</style></head><body>
<header><h1>概念卡 · 证候与证</h1>
<div class="meta" id="meta"></div></header>
<div class="bar">
  <input id="q" placeholder="搜证候名 / 方名 / 病种（如：血瘀、小柴胡汤、痛经）">
  <select id="lv"><option value="">全部</option><option value="证">证卡（索引）</option><option value="候">候卡（引文）</option></select>
</div>
<main id="list"></main>
<script>
const DATA = ${json};
const cards = DATA.cards;
const fmt = (n) => n.toLocaleString('zh-CN');
document.getElementById('meta').textContent =
  '共 ' + fmt(DATA.counts.total) + ' 张（证 ' + DATA.counts.zheng + ' · 候 ' + DATA.counts.hou +
  '，其中 ' + DATA.counts.houWithCourse + ' 张能落到课程章）· 引文 ' + fmt(DATA.counts.hanzi) + ' 汉字 · 由 ' + DATA.generated + ' 生成';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function render() {
  const q = document.getElementById('q').value.trim();
  const lv = document.getElementById('lv').value;
  const hit = cards.filter((c) => (!lv || c.level === lv) &&
    (!q || (c.name + ' ' + (c.fang || '') + ' ' + (c.diseases || []).join(' ') + ' ' + (c.family || '')).includes(q)));
  document.getElementById('list').innerHTML = hit.slice(0, 300).map((c) => {
    const head = '<h2>' + esc(c.name) + '<span class="tag">' + c.level + (c.kind === 'quote' ? ' · 引文' : ' · 索引') + '</span></h2>';
    const body = c.kind === 'quote'
      ? '<div class="lbl">定义（原文）</div><div class="q">' + esc(c.definition) + '</div>' +
        '<div class="lbl">症状（原文，去页码标记）</div><div class="q">' + esc(c.syndromeView || c.syndrome) + '</div>' +
        '<div class="src">方：' + esc(c.fang || '未取到') + ' · 底本印张 ' + esc(c.source.printed) + ' · ' + esc(c.source.entry) + '</div>' +
        '<div class="src">课程落点：' + (c.course ? esc(c.course.subject) + ' 第' + c.course.chapter + '章' : '课程正文未逐字命中，留空') + '</div>'
      : '<div class="lbl">病种（' + (c.diseases || []).length + '）</div><div class="q">' + esc((c.diseases || []).join('、') || '—') + '</div>' +
        '<div class="lbl">常用方</div><div class="q">' + esc((c.fang || []).join('；') || '—') + '</div>' +
        '<div class="src">家族：' + esc(c.family) + ' · 课程：' + esc((c.courses || []).join('/')) + '</div>';
    const pr = '<details><summary>苏格拉底式提问（3）</summary><ol>' + c.prompts.map((p) => '<li>' + esc(p) + '</li>').join('') + '</ol></details>';
    return '<article class="card">' + head + body + pr + '</article>';
  }).join('') || '<div class="empty">没有匹配的卡</div>';
}
document.getElementById('q').addEventListener('input', render);
document.getElementById('lv').addEventListener('change', render);
render();
</script></body></html>`;
}

const html = renderHtml(payload);

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(OUT_JSON)) bad.push('缺 data/concept-cards.json');
  else {
    const onDisk = readJson(OUT_JSON, null);
    const same = JSON.stringify(onDisk) === JSON.stringify(payload);
    if (!same) bad.push('data/concept-cards.json 与重算不一致');
  }
  if (!fs.existsSync(OUT_HTML)) bad.push('缺 site/concept-cards.html');
  // 逐字回查：定义与症状必须仍是底本条目的子串
  const byCode = new Map(IDX.map((e) => [e.code, e]));
  let quoteBad = 0;
  let courseBad = 0;
  for (const c of cards) {
    if (c.kind !== 'quote') continue;
    const e = byCode.get(c.id);
    if (!e || !String(e['治法首句']).includes(c.definition) || !String(e['方症首段']).includes(c.syndrome)) quoteBad += 1;
    if (c.course) {
      const list = chapters(c.course.dept, c.course.subject);
      const ch = list.find((x) => x.chapter === c.course.chapter);
      if (!ch || !ch.text.includes(c.course.hit)) courseBad += 1;
    }
  }
  if (quoteBad) bad.push(`${quoteBad} 张卡的定义/症状不再是底本逐字子串`);
  if (courseBad) bad.push(`${courseBad} 张卡的课程落点回查不到`);
  if (bad.length) {
    console.error('✗ 概念卡门未通过：\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`✓ 概念卡一致：${payload.counts.total} 张（证 ${payload.counts.zheng} · 候 ${payload.counts.hou}）· ` +
    `逐字回查 0 例外 · 可落课程章 ${payload.counts.houWithCourse} 张`);
} else {
  fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT_HTML, html, 'utf8');
  console.log(`✓ 概念卡 ${payload.counts.total} 张（证 ${payload.counts.zheng} · 候 ${payload.counts.hou}）· ` +
    `引文 ${payload.counts.hanzi} 汉字 · 可落课程章 ${payload.counts.houWithCourse} · 有方 ${payload.counts.houWithFang}`);
  console.log('  → data/concept-cards.json · site/concept-cards.html');
}
