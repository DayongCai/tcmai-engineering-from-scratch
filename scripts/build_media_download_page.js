#!/usr/bin/env node
/**
 * scripts/build_media_download_page.js —— 生成 App 用的下载导航页 + 全局索引
 *
 * 输入：D:/tcm-release/bundle-index.json（189 门 / 193 卷 / sha256 权威清单）
 * 输出：
 *   D:/tcm-release/media-index.json     机器可读（App 直接吃：课程 → 分卷 → 直链）
 *   D:/tcm-release/media-download.html  单文件静态页（按院系分组，逐卷直链 + 镜像回退）
 *
 * 口径：不写个人姓名与职务；来源只写「本资料为人类共同知识财产的整理与再表述」。
 * 用法：node scripts/build_media_download_page.js [--repo DayongCai/tcm-course-media] [--tag media-v1]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const argv = process.argv.slice(2);
const argOf = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const REPO = argOf('--repo', 'DayongCai/tcm-course-media');
const TAG = argOf('--tag', 'media-v1');
const BOOKS_REPO = argOf('--books-repo', 'DayongCai/tcm-course-books');
const BOOKS_TAG = argOf('--books-tag', 'books-v1');
const MIRROR = 'https://ghfast.top/';
const RELEASE = path.resolve('D:/tcm-release');
const INDEX = path.join(RELEASE, 'bundle-index.json');

const DEPT_TITLE = {
  '01-zhongyi': '中医系',
  '02-zhongyao': '中药系',
  '03-zhenjiu': '针灸系',
  '04-gushang': '骨伤系',
  '05-huli': '护理系',
  '06-guanli': '管理系',
  '07-zhineng': '智能系',
  '08-wuguan': '五官口腔系',
  '09-jichu': '基础医学院',
};

if (!fs.existsSync(INDEX)) {
  console.error(`找不到 ${INDEX}（先跑 node platform/pipeline/pack_release.js）`);
  process.exit(1);
}

const bundle = JSON.parse(fs.readFileSync(INDEX, 'utf8'));
const base = `https://github.com/${REPO}/releases/download/${TAG}/`;

// 章节级二级索引（可选）：存在时在页面上给出单章点播入口与统计
let chaptersDoc = null;
const chaptersPath = path.join(RELEASE, 'media-chapters.json');
if (fs.existsSync(chaptersPath)) {
  chaptersDoc = JSON.parse(fs.readFileSync(chaptersPath, 'utf8'));
}
const chapterCount = new Map();
if (chaptersDoc) {
  for (const c of chaptersDoc.chapters) {
    chapterCount.set(c.course, (chapterCount.get(c.course) || 0) + 1);
  }
}

const courses = bundle.bundles.map((b) => {
  const [dept, slug] = b.course.split('/');
  return {
    id: b.course,
    dept,
    deptTitle: DEPT_TITLE[dept] || dept,
    slug,
    title: b.title,
    chapters: b.chapterCount,
    durationSec: Math.round(b.totalDurationSec || 0),
    bytes: b.totalBytes,
    parts: b.parts.map((p) => ({
      n: p.part,
      name: p.file,
      bytes: p.bytes,
      sha256: p.sha256,
      url: base + encodeURIComponent(p.file),
      mirror: MIRROR + base + encodeURIComponent(p.file),
    })),
  };
});

const totals = {
  courses: courses.length,
  chapters: courses.reduce((a, c) => a + c.chapters, 0),
  parts: courses.reduce((a, c) => a + c.parts.length, 0),
  bytes: courses.reduce((a, c) => a + c.bytes, 0),
  durationSec: courses.reduce((a, c) => a + c.durationSec, 0),
};

const indexJson = {
  schema: 'tcm-media-index/1',
  generatedAt: new Date().toISOString().slice(0, 10),
  repo: REPO,
  tag: TAG,
  mirrorBase: MIRROR,
  note: '本资料为人类共同知识财产的整理与再表述，不等于原著；引用只为溯源，不署个人姓名与职务。',
  totals,
  books: {
    repo: BOOKS_REPO,
    tag: BOOKS_TAG,
    page: `https://github.com/${BOOKS_REPO}/releases/tag/${BOOKS_TAG}`,
    mirror: MIRROR + `https://github.com/${BOOKS_REPO}/releases/tag/${BOOKS_TAG}`,
  },
  chapterIndex: chaptersDoc ? {
    asset: 'media-chapters.json',
    url: base + 'media-chapters.json',
    mirror: MIRROR + base + 'media-chapters.json',
    schema: chaptersDoc.schema,
    totals: chaptersDoc.totals,
    howto: 'chapter → part/idx；再按 idx 里的 {o,s} 发 Range: bytes=o-(o+s-1) 取单个切片，即单章点播。',
  } : { asset: null, note: '尚未生成章节级索引（跑 npm run media:chapters）' },
  courses,
};
fs.writeFileSync(path.join(RELEASE, 'media-index.json'),
  JSON.stringify(indexJson, null, 2) + '\n', 'utf8');

const gb = (n) => (n / 1073741824).toFixed(2);
const mb = (n) => (n / 1048576).toFixed(1);
const hm = (s) => `${Math.floor(s / 3600)} 小时 ${Math.round((s % 3600) / 60)} 分`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const byDept = new Map();
for (const c of courses) {
  if (!byDept.has(c.dept)) byDept.set(c.dept, []);
  byDept.get(c.dept).push(c);
}
for (const list of byDept.values()) list.sort((a, b) => a.slug.localeCompare(b.slug));

const rows = [...byDept.entries()].map(([dept, list]) => {
  const dch = list.reduce((a, c) => a + c.chapters, 0);
  const dbytes = list.reduce((a, c) => a + c.bytes, 0);
  const body = list.map((c) => `
      <tr class="course">
        <td><b>${esc(c.title)}</b><span class="slug">${esc(c.slug)}</span></td>
        <td class="num">${c.chapters}</td>
        <td class="num">${hm(c.durationSec)}</td>
        <td class="num">${mb(c.bytes)} MB</td>
        <td class="dl">${c.parts.map((p) => `<a href="${p.url}">第 ${p.n} 卷</a><a class="mirror" href="${p.mirror}">镜像</a>`).join('')}</td>
      </tr>`).join('');
  return `
    <section>
      <h2>${esc(DEPT_TITLE[dept] || dept)} <span class="dim">${list.length} 门 · ${dch} 章 · ${gb(dbytes)} GB</span></h2>
      <table>
        <thead><tr><th>课程</th><th class="num">章</th><th class="num">时长</th><th class="num">体积</th><th>下载</th></tr></thead>
        <tbody>${body}</tbody>
      </table>
    </section>`;
}).join('');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>课程视频 · 离线包下载（${esc(TAG)}）</title>
<style>
  :root { --bg:#0d0a07; --panel:#1a1610; --line:#2a2218; --fg:#e8e0d2; --dim:#a89a86; --accent:#c9a25a; }
  * { box-sizing:border-box; }
  body { margin:0; background:var(--bg); color:var(--fg);
         font-family:"Noto Serif SC","Source Han Serif CN","Songti SC",SimSun,serif;
         line-height:1.75; padding:48px 5vw 96px; }
  h1 { font-size:30px; margin:0 0 6px; letter-spacing:.02em; }
  .lede { color:var(--dim); margin:0 0 28px; max-width:70ch; }
  .kpi { display:flex; gap:38px; flex-wrap:wrap; margin:0 0 34px; padding:18px 22px;
         background:var(--panel); border:1px solid var(--line); border-radius:10px; }
  .kpi div span { display:block; color:var(--dim); font-size:13px; }
  .kpi div b { font-size:20px; font-weight:600; color:var(--accent); }
  h2 { font-size:20px; margin:34px 0 10px; padding-top:16px; border-top:1px solid var(--line); }
  h2 .dim { font-size:13px; color:var(--dim); font-weight:400; margin-left:8px; }
  table { width:100%; border-collapse:collapse; font-size:15px; }
  th,td { text-align:left; padding:9px 10px; border-bottom:1px solid var(--line); vertical-align:top; }
  th { color:var(--dim); font-weight:500; font-size:13px; letter-spacing:.06em; }
  td.num { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .slug { display:block; color:var(--dim); font-size:12px; font-family:ui-monospace,Consolas,monospace; }
  .dl a { color:var(--accent); text-decoration:none; margin-right:10px; white-space:nowrap; }
  .dl a.mirror { color:var(--dim); font-size:13px; }
  .dl a:hover { text-decoration:underline; }
  footer { margin-top:46px; color:var(--dim); font-size:13px; border-top:1px solid var(--line); padding-top:18px; }
  footer a { color:var(--accent); text-decoration:none; }
  code { font-family:ui-monospace,Consolas,monospace; font-size:13px; color:var(--accent); }
</style>
</head>
<body>
  <h1>课程视频 · 离线包下载</h1>
  <p class="lede">${totals.courses} 门课程、${totals.chapters} 章、${totals.parts} 个分卷，共 ${gb(totals.bytes)} GB。
  每门课按卷打包（HLS 1080p / 540p 双档 + 字幕与海报），下载后解包即得 <code>index.m3u8</code>。
  直连慢时点「镜像」。</p>

  <div class="kpi">
    <div><span>课程</span><b>${totals.courses}</b></div>
    <div><span>章节</span><b>${totals.chapters}</b></div>
    <div><span>分卷</span><b>${totals.parts}</b></div>
    <div><span>总体积</span><b>${gb(totals.bytes)} GB</b></div>
    <div><span>总时长</span><b>${hm(totals.durationSec)}</b></div>
    ${chaptersDoc ? `<div><span>章节索引</span><b>${chaptersDoc.totals.chapters} 章</b></div>` : ''}
  </div>

  <p class="lede">配套教材：<a href="https://github.com/${BOOKS_REPO}/releases/tag/${BOOKS_TAG}">五卷 EPUB / PDF</a>
  （<a href="${MIRROR}https://github.com/${BOOKS_REPO}/releases/tag/${BOOKS_TAG}">镜像</a>）。</p>

  ${rows}

  <footer>
    本资料为人类共同知识财产的整理与再表述，不等于原著；引用只为溯源，不署个人姓名与职务。<br>
    机器可读清单：<code>media-index.json</code>（课程/分卷）；单章点播用 <code>media-chapters.json</code> + 各分卷的 <code>*.tar.idx.json</code>。<br>
    直链格式 <code>${esc(base)}&lt;分卷名&gt;</code>；GitHub 附件支持 Range，按索引里的 <code>o</code>（数据起始）与 <code>s</code>（字节）取
    <code>Range: bytes=o-(o+s-1)</code> 即可只下这一章的切片，不必整包。<br>
    仓库：<a href="https://github.com/${REPO}/releases/tag/${TAG}">${REPO} · ${TAG}</a>
  </footer>
</body>
</html>
`;
fs.writeFileSync(path.join(RELEASE, 'media-download.html'), html, 'utf8');

console.log(`✅ media-index.json · media-download.html`);
console.log(`   ${totals.courses} 门 · ${totals.chapters} 章 · ${totals.parts} 卷 · ${gb(totals.bytes)} GB · ${hm(totals.durationSec)}`);
