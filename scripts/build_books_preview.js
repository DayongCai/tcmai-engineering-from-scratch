#!/usr/bin/env node
/**
 * scripts/build_books_preview.js —— 生成书卷在线预览页（PDF.js 单文件封装）
 *
 * 产物：`textbooks/build/books-preview.html`
 *   · PDF.js 与其 worker **全部内联**（不引任何 CDN；worker 走 Blob URL）
 *   · 同一目录下的 5 个 PDF 直接可预览（同源）；跨源时页内给出下载与镜像回退
 *   · 暖色深底 + 宋体栈，与 media-download.html 同一套视觉语言
 *
 * 依赖：platform/vendor/pdfjs/{pdf.min.js,pdf.worker.min.js}（pdfjs-dist 3.11.174）
 * 用法：node scripts/build_books_preview.js [--out textbooks/build/books-preview.html]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const outArgIdx = process.argv.indexOf('--out');
const OUT = outArgIdx >= 0
  ? path.resolve(process.argv[outArgIdx + 1])
  : path.join(ROOT, 'textbooks', 'build', 'books-preview.html');

const PDFJS = fs.readFileSync(path.join(ROOT, 'platform', 'vendor', 'pdfjs', 'pdf.min.js'), 'utf8');
const WORKER = fs.readFileSync(path.join(ROOT, 'platform', 'vendor', 'pdfjs', 'pdf.worker.min.js'), 'utf8');

const BUILD = path.join(ROOT, 'textbooks', 'build');
// 下载地址里的 tag 取发布清单 books-release.json（publish_books_github.py 写），
// 没发布过时兜底 books-v2 —— 别再把 tag 硬编码成旧的。
const RELEASE_BASE = (() => {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(BUILD, 'books-release.json'), 'utf8'));
    if (j.downloadBase) return j.downloadBase;
  } catch (_) { /* 没发布过：用兜底 */ }
  return 'https://github.com/DayongCai/tcm-course-books/releases/download/books-v2/';
})();
const VOLUMES = [
  { file: 'volume-1-sheng.pdf', name: '第一卷 · 生', sub: '中医基础与临床主干' },
  { file: 'volume-2-zhang.pdf', name: '第二卷 · 长', sub: '内科、方药与辨证' },
  { file: 'volume-3-zhuang.pdf', name: '第三卷 · 壮', sub: '针灸推拿与骨伤' },
  { file: 'volume-4-lao.pdf', name: '第四卷 · 老', sub: '老年、康复与护理' },
  { file: 'volume-5-yi.pdf', name: '第五卷 · 已', sub: '管理、智能与人文' },
].filter((v) => fs.existsSync(path.join(BUILD, v.file)));

if (!VOLUMES.length) {
  console.error('✗ textbooks/build 下没有 PDF（先跑 npm run textbooks:pdf）');
  process.exit(1);
}

let series = null;
try {
  series = JSON.parse(fs.readFileSync(path.join(BUILD, 'books-series.json'), 'utf8'));
} catch { /* 可选 */ }

const chaptersOf = (file) => {
  const id = file.replace('.pdf', '').replace('volume-', '');
  const v = (series && (series.volumes || series).find?.((x) => String(x.id || x.slug || '').includes(id)));
  if (!v) return null;
  const n = v.chapterCount ?? (Array.isArray(v.chapters) ? v.chapters.length : null);
  return n;
};

const mb = (p) => (fs.statSync(p).size / 1048576).toFixed(1);

const volumeButtons = VOLUMES.map((v, i) => {
  const ch = chaptersOf(v.file);
  const size = mb(path.join(BUILD, v.file));
  return `      <button class="vol${i === 0 ? ' active' : ''}" data-file="${v.file}" data-idx="${i}">
        <b>${v.name}</b><span class="sub">${v.sub}</span>
        <span class="meta">${ch ? ch + ' 章 · ' : ''}${size} MB</span>
      </button>`;
}).join('\n');

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>课程教材 · 在线预览</title>
<style>
  :root { --bg:#0d0a07; --panel:#1a1610; --line:#2a2218; --fg:#e8e0d2; --dim:#a89a86; --accent:#c9a25a; }
  * { box-sizing:border-box; }
  html,body { height:100%; }
  body { margin:0; background:var(--bg); color:var(--fg); display:flex;
         font-family:"Noto Serif SC","Source Han Serif CN","Songti SC",SimSun,serif; }
  aside { width:268px; flex:none; border-right:1px solid var(--line); padding:22px 16px; overflow:auto; }
  aside h1 { font-size:19px; margin:0 0 4px; letter-spacing:.02em; }
  aside p.lede { color:var(--dim); font-size:12.5px; margin:0 0 18px; line-height:1.7; }
  .vol { display:block; width:100%; text-align:left; background:transparent; color:inherit;
         border:1px solid transparent; border-radius:9px; padding:10px 12px; margin-bottom:8px;
         cursor:pointer; font:inherit; line-height:1.5; }
  .vol:hover { border-color:var(--line); background:var(--panel); }
  .vol.active { border-color:var(--accent); background:var(--panel); }
  .vol b { display:block; font-size:15px; }
  .vol .sub { display:block; color:var(--dim); font-size:12px; }
  .vol .meta { display:block; color:var(--accent); font-size:12px; margin-top:2px; }
  main { flex:1; display:flex; flex-direction:column; min-width:0; }
  .bar { display:flex; align-items:center; gap:10px; padding:12px 18px; border-bottom:1px solid var(--line); }
  .bar button, .bar input { font:inherit; color:var(--fg); background:var(--panel);
         border:1px solid var(--line); border-radius:7px; padding:5px 10px; }
  .bar button { cursor:pointer; }
  .bar button:disabled { opacity:.4; cursor:default; }
  .bar input { width:64px; text-align:center; }
  .bar .grow { flex:1; }
  .bar .info { color:var(--dim); font-size:13px; font-variant-numeric:tabular-nums; }
  .stage { flex:1; overflow:auto; padding:18px; display:flex; justify-content:center; align-items:flex-start; }
  canvas { background:#fff; box-shadow:0 6px 26px rgba(0,0,0,.55); border-radius:3px; max-width:100%; }
  .hint { color:var(--dim); font-size:13px; line-height:1.9; max-width:52ch; margin:40px auto; }
  .hint a { color:var(--accent); }
  .err { color:#e08a7a; }
  @media (max-width:820px) { aside { display:none; } }
</style>
</head>
<body>
<aside>
  <h1>课程教材 · 在线预览</h1>
  <p class="lede">五卷本教材（EPUB / PDF 同源）。页面与 PDF.js 全部内联，不连任何 CDN；
  先用第一卷打开，左侧切换卷次。</p>
${volumeButtons}
  <p class="lede" style="margin-top:16px">本资料为人类共同知识财产的整理与再表述，不等于原著；
  引用只为溯源，不署个人姓名与职务。</p>
</aside>

<main>
  <div class="bar">
    <button id="prev" title="上一页（←）">←</button>
    <input id="page" value="1" inputmode="numeric" title="页码">
    <span class="info" id="total">/ –</span>
    <button id="next" title="下一页（→）">→</button>
    <span class="grow"></span>
    <button id="zoomOut" title="缩小">−</button>
    <button id="zoomIn" title="放大">+</button>
    <button id="fit" title="适应宽度">适应宽度</button>
    <a id="dl" href="#" download style="color:var(--accent);font-size:13px;text-decoration:none;margin-left:6px">下载本卷</a>
    <a id="mirror" href="#" target="_blank" rel="noreferrer" style="color:var(--dim);font-size:13px;text-decoration:none">镜像</a>
  </div>
  <div class="stage"><div class="hint" id="hint">正在加载…</div><canvas id="cv" style="display:none"></canvas></div>
</main>

<script>/* pdf.js 3.11.174（内联，勿改） */
${PDFJS}
</script>
<script id="pdfjs-worker" type="text/plain">${WORKER.replace(/<\/script>/gi, '<\\/script>')}</script>
<script>
(function () {
  var pdfjsLib = window['pdfjs-dist/build/pdf'] || window.pdfjsLib;
  var workerSrc = URL.createObjectURL(new Blob([document.getElementById('pdfjs-worker').textContent],
    { type: 'text/javascript' }));
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;

  var VOLUMES = ${JSON.stringify(VOLUMES)};
  var RELEASE = ${JSON.stringify(RELEASE_BASE)};
  var MIRROR = 'https://ghfast.top/' + RELEASE;

  var cv = document.getElementById('cv');
  var ctx = cv.getContext('2d');
  var hint = document.getElementById('hint');
  var pageInput = document.getElementById('page');
  var totalEl = document.getElementById('total');
  var stage = document.querySelector('.stage');

  var doc = null, pageNo = 1, scale = 1.4, fitWidth = false, rendering = false, pending = null;
  var current = 0;

  function setLinks(file) {
    document.getElementById('dl').href = file;
    document.getElementById('mirror').href = MIRROR + file;
  }

  function fail(msg) {
    hint.style.display = 'block';
    hint.className = 'hint err';
    hint.innerHTML = msg;
    cv.style.display = 'none';
  }

  function render() {
    if (!doc) return;
    if (rendering) { pending = pageNo; return; }
    rendering = true;
    doc.getPage(pageNo).then(function (page) {
      var base = page.getViewport({ scale: 1 });
      var target = fitWidth ? (stage.clientWidth - 48) / base.width : scale;
      var vp = page.getViewport({ scale: target });
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.floor(vp.width * dpr);
      cv.height = Math.floor(vp.height * dpr);
      cv.style.width = Math.floor(vp.width) + 'px';
      cv.style.height = Math.floor(vp.height) + 'px';
      var rc = { canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null };
      page.render(rc).promise.then(function () {
        rendering = false;
        cv.style.display = 'block';
        hint.style.display = 'none';
        pageInput.value = pageNo;
        // 供自动化验收：headless 浏览器 dump-dom 时可读到这两个标记
        document.documentElement.dataset.previewReady = '1';
        document.documentElement.dataset.previewPages = String(doc.numPages);
        document.documentElement.dataset.previewVolume = VOLUMES[current].file;
        if (pending && pending !== pageNo) { pageNo = pending; pending = null; render(); }
      });
    }).catch(function (e) {
      rendering = false;
      fail('这一页渲染失败：' + e.message);
    });
  }

  function load(i) {
    current = i;
    var v = VOLUMES[i];
    document.querySelectorAll('.vol').forEach(function (b, k) { b.classList.toggle('active', k === i); });
    setLinks(v.file);
    hint.style.display = 'block';
    hint.className = 'hint';
    hint.textContent = '正在加载 ' + v.name + ' …';
    cv.style.display = 'none';
    pdfjsLib.getDocument({ url: v.file }).promise.then(function (d) {
      doc = d; pageNo = 1;
      totalEl.textContent = '/ ' + d.numPages;
      render();
    }).catch(function (e) {
      var crossOrigin = /file:|Failed to fetch|CORS|NetworkError/i.test(e.message + ' ' + location.protocol);
      fail('无法读取 <code>' + v.file + '</code>：' + e.message +
        '<br><br>' + (crossOrigin
          ? '这多半是跨源或本地 file:// 打开导致的。请在发布站点（与 PDF 同源）打开本页，或用下面的链接直接下载。'
          : '请确认 PDF 与本页在同一目录。') +
        '<br><br><a href="' + v.file + '" download>下载 ' + v.name + '</a> · ' +
        '<a href="' + MIRROR + v.file + '" target="_blank" rel="noreferrer">镜像下载</a>');
    });
  }

  document.querySelectorAll('.vol').forEach(function (b) {
    b.addEventListener('click', function () { load(Number(b.dataset.idx)); });
  });

  function go(delta) {
    if (!doc) return;
    var n = Math.min(Math.max(1, pageNo + delta), doc.numPages);
    if (n !== pageNo) { pageNo = n; render(); }
  }
  document.getElementById('prev').onclick = function () { go(-1); };
  document.getElementById('next').onclick = function () { go(1); };
  document.getElementById('zoomIn').onclick = function () { fitWidth = false; scale = Math.min(scale + .25, 4); render(); };
  document.getElementById('zoomOut').onclick = function () { fitWidth = false; scale = Math.max(scale - .25, .5); render(); };
  document.getElementById('fit').onclick = function () { fitWidth = true; render(); };
  pageInput.addEventListener('change', function () {
    if (!doc) return;
    var n = parseInt(pageInput.value, 10);
    if (!isNaN(n)) { pageNo = Math.min(Math.max(1, n), doc.numPages); render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (e.target === pageInput) return;
    if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(-1); }
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); go(1); }
    if (e.key === 'Home') { e.preventDefault(); pageNo = 1; render(); }
    if (e.key === 'End' && doc) { e.preventDefault(); pageNo = doc.numPages; render(); }
  });

  // 支持 ?v=<序号> 直接打开某一卷（便于分享与自动化验收）
  var qv = parseInt((location.search.match(/[?&]v=([0-9]+)/) || [])[1], 10);
  load(!isNaN(qv) && VOLUMES[qv] ? qv : 0);
})();
</script>
</body>
</html>
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, 'utf8');
const kb = (fs.statSync(OUT).size / 1024).toFixed(0);
console.log(`✅ ${path.relative(ROOT, OUT)} · ${kb} KB · ${VOLUMES.length} 卷（PDF.js 内联，无 CDN）`);
