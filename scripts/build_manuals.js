#!/usr/bin/env node
/**
 * scripts/build_manuals.js —— 把 manuals/<slug>/ 渲染成站点的静态页
 *
 * 为什么不用 site/app.js 那套客户端渲染：手册是「讲一个系统」的长文，
 * 需要能直接双击打开、能被搜索引擎读到、能被 PDF 工具抓取。静态生成最省事，
 * 也避免把 137 MB 的 content.js 拉进一个只需要文字与代码块的页面。
 *
 * 输入：manuals/<slug>/{manual.json,index.md} + package.json + git HEAD
 * 输出：site/manuals.html（索引）、site/manual-<slug>.html（每本）
 *
 * 用法：
 *   node scripts/build_manuals.js            # 生成
 *   node scripts/build_manuals.js --check    # 只比对（CI 用；手改生成页会判红）
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const md = require('../site/md');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const MANUALS = path.join(ROOT, 'manuals');
const CHECK = process.argv.includes('--check');

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

/**
 * 页头与页脚与 site/app.js 的 shell() 保持一致。
 * 这里复制而不是 require app.js：app.js 是浏览器脚本（顶部直接读 window），Node 里跑不了。
 */
const NAV = [
  ['index.html', '总览'],
  ['catalog.html', '课程目录'],
  ['roadmap.html', '进度'],
  ['paths.html', '学习路径'],
  ['glossary.html', '术语表'],
  ['semtensor.html', '语义张量'],
  ['books.html', '教材'],
  ['manuals.html', '手册'],
  ['zhenghou.html', '证候辞典'],
  ['about.html', '关于'],
];

const esc = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function head(page, title, desc) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${esc(title)} · 中医药 · 从零工程 | tcmai-engineering-from-scratch</title>
<meta name="description" content="${esc(desc)}"/>
<meta name="color-scheme" content="light"/>
<link rel="stylesheet" href="style.css"/>
</head>
<body data-page="${page}">
<header class="site-header"><div class="inner">
  <div class="brand"><span class="zh">中医药 · 从零工程</span><span class="en">tcmai / from scratch</span></div>
  <nav class="site-nav">
    ${NAV.map(([href, label]) => `<a href="${href}" ${href === page ? 'aria-current="page"' : ''}>${label}</a>`).join('')}
  </nav>
</div></header>`;
}

function foot() {
  return `<footer class="site-footer"><div class="inner">
  <div>© 2026 tcmai-engineering-from-scratch · MIT</div>
  <div><a href="../README.md">README</a> · <a href="../CONTRIBUTING.md">贡献手册</a> · <a href="../ROADMAP.md">ROADMAP</a></div>
  <div class="small">教育用途，不构成临床诊疗建议。</div>
</div></footer>`;
}

/** 正文里的 `<!-- run: cmd -->` + console 块 → 普通 console 块（标记不进渲染结果） */
function stripRunMarkers(src) {
  return src.replace(/<!-- run: (.+?) -->\r?\n/g, '');
}

function stats(manual, src) {
  const sections = (src.match(/^### /gm) || []).length;
  // captured 只数「围栏外」的 run 标记 —— 正文里有用 ```markdown 包着的示例，那不是可核的命令块
  let captured = 0;
  let inFence = false;
  for (const line of src.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (!inFence && /^<!-- run: /.test(line)) captured += 1;
  }
  return { parts: manual.parts.length, sections, captured };
}

/** 手册 PDF 是否已生成（build_manuals_pdf.js 产出，缺失时不渲染链接，避免 404） */
function hasPdf(id) {
  return fs.existsSync(path.join(SITE, 'manuals-pdf', `${id}.pdf`));
}

function loadManuals() {
  if (!fs.existsSync(MANUALS)) return [];
  return fs.readdirSync(MANUALS, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      const dir = path.join(MANUALS, e.name);
      const metaPath = path.join(dir, 'manual.json');
      const mdPath = path.join(dir, 'index.md');
      if (!fs.existsSync(metaPath) || !fs.existsSync(mdPath)) return null;
      const manual = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      const src = fs.readFileSync(mdPath, 'utf8');
      return { dir, manual, src, st: stats(manual, src) };
    })
    .filter(Boolean)
    .sort((a, b) => a.manual.id.localeCompare(b.manual.id));
}

const STYLE = `<style>
.manual-lead{max-width:720px}
.manual-card{border:1px solid var(--line);border-radius:var(--radius);padding:22px 24px;margin:18px 0;background:#fff}
.manual-card h2{margin:0 0 4px}
.manual-card .ver{font-family:var(--mono);font-size:12px;color:var(--muted);margin-bottom:10px}
.manual-card .parts{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}
.manual-card .parts span{font-size:12px;border:1px solid var(--line);border-radius:999px;padding:2px 10px;color:var(--muted)}
.manual-card .acts{display:flex;gap:14px;flex-wrap:wrap;font-size:14px;margin-top:10px}
.manual-doc{max-width:820px}
.manual-doc .doc-ver{font-family:var(--mono);font-size:12px;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:10px;margin-bottom:22px}
.manual-doc pre{background:#1f1d19;color:#f3efe4;padding:14px 16px;border-radius:8px;overflow:auto;font-size:13px;line-height:1.6}
.manual-doc code{font-family:var(--mono)}
.manual-doc h2{margin-top:38px;border-top:1px solid var(--line);padding-top:20px}
.manual-doc h3{margin-top:26px}
.manual-doc table{border-collapse:collapse;width:100%;font-size:14px}
.manual-doc th,.manual-doc td{border:1px solid var(--line);padding:6px 10px;text-align:left}
/* 打印 / PDF：去掉导航与页脚，代码块换浅底（省墨、可读），表格与代码块不跨页断开 */
@media print{
  .site-header,.site-footer,.no-print{display:none!important}
  body{background:#fff}
  main{padding:0;max-width:none}
  .manual-doc{max-width:none}
  .manual-doc pre{background:#f6f4ee;color:#1b1a17;border:1px solid #ddd7c8;break-inside:avoid}
  .manual-doc pre code{color:inherit}
  .manual-doc h1,.manual-doc h2,.manual-doc h3{break-after:avoid}
  .manual-doc table{break-inside:avoid}
  .manual-doc a{color:inherit;text-decoration:none}
}
</style>`;

function renderIndex(list) {
  const cards = list.map(({ manual, st }) => {
    const parts = manual.parts.map((p) => `<span>${esc(p.title)}</span>`).join('');
    return `<article class="manual-card" id="${esc(manual.id)}">
  <h2><a href="manual-${esc(manual.id)}.html">${esc(manual.title)}</a></h2>
  <p class="muted">${esc(manual.subtitle)}</p>
  <p>${esc(manual.blurb)}</p>
  <div class="parts">${parts}</div>
  <div class="ver">${esc(manual.scope)} · ${st.parts} parts · ${st.sections} sections · ${st.captured} captured</div>
  <div class="acts">
    <a href="manual-${esc(manual.id)}.html">读手册</a>
    ${hasPdf(manual.id) ? `<a href="manuals-pdf/${esc(manual.id)}.pdf">下载 PDF</a>` : ''}
    <a href="../manuals/${esc(manual.id)}/index.md">Markdown 源</a>
    <a href="../manuals/${esc(manual.id)}/">源码目录</a>
  </div>
</article>`;
  }).join('\n');

  return `${head('manuals', '手册 Manuals', '工程手册 —— 一本讲一个主题，讲到这一个确切的版本为止')}
${STYLE}
<main>
<div class="manual-lead">
<h1>手册 · Manuals</h1>
<p>每本手册讲清一个主题、并钉在这一个确切的版本上：从它的用途，到每一条命令与它的真实输出。
正文里的命令块由<strong>真实运行</strong>产生，再由 <code>capture.js</code> 重出并比对 ——
如果某条命令的输出变了而正文没改，校验会判红。</p>
<p class="muted">Read 是网页版；Rerun 是一条命令重出全部命令块（每个目录自带 <code>capture.js</code>）；
Keep（PDF）尚未提供。</p>
</div>
${cards || '<p class="muted">manuals/ 下还没有手册。</p>'}
</main>
${foot()}
</body>
</html>
`;
}

function renderManual({ manual, src, st }) {
  const body = md.render(stripRunMarkers(src));
  // 版本行钉的是「capture 时的版本与 commit」，不是当前 HEAD ——
  // 否则每提交一次，页面里的 commit 就与生成时不同，--check 会永远红。
  const ver = `v${manual.captured_version || pkg.version} · ${manual.captured_commit || 'unknown'} · ${manual.captured_at} · ${manual.edition}`;
  return `${head(`manual-${manual.id}`, manual.title, manual.subtitle)}
${STYLE}
<main>
<div class="manual-doc">
<p class="no-print"><a href="manuals.html">← 全部手册</a>${hasPdf(manual.id) ? ` · <a href="manuals-pdf/${esc(manual.id)}.pdf">下载 PDF</a>` : ''}</p>
<h1>${esc(manual.title)}</h1>
<p class="muted">${esc(manual.subtitle)}</p>
<p class="doc-ver">${esc(manual.scope)} · ${ver} · ${st.parts} parts · ${st.sections} sections · ${st.captured} captured</p>
${body}
<hr/>
<p class="muted">重出这本手册的命令块：<code>${esc(manual.capture || `node manuals/${manual.id}/capture.js`)}</code>
（加 <code>--check</code> 只比对，加 <code>--write</code> 重出）</p>
</div>
</main>
${foot()}
</body>
</html>
`;
}

const list = loadManuals();
const outputs = new Map();
outputs.set(path.join(SITE, 'manuals.html'), renderIndex(list));
for (const item of list) {
  outputs.set(path.join(SITE, `manual-${item.manual.id}.html`), renderManual(item));
}

if (CHECK) {
  const drift = [];
  for (const [file, html] of outputs) {
    const want = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (want !== html) drift.push(path.relative(ROOT, file));
  }
  if (drift.length) {
    console.error(`✗ 手册页与源不一致 ${drift.length} 个：${drift.join('、')}`);
    console.error('  跑 `npm run manuals` 重建；手改生成页会被判红。');
    process.exit(1);
  }
  console.log(`✓ 手册页与源一致（${list.length} 本 · ${outputs.size} 个页面）`);
} else {
  for (const [file, html] of outputs) fs.writeFileSync(file, html, 'utf8');
  console.log(`✓ 生成 ${outputs.size} 个页面：${[...outputs.keys()].map((f) => path.relative(ROOT, f)).join('、')}`);
}
