#!/usr/bin/env node
/**
 * scripts/build_manuals_pdf.js —— 把手册页打成 PDF（Keep）
 *
 * 为什么走浏览器而不是 pandoc：本仓的教材线用 pandoc + xelatex，但手册只需要
 * 「网页版原样打印」，浏览器自带的 print-to-pdf 更贴近 Read 版，且不需要 LaTeX 字体链。
 * 原则与 build_book.js 一致：**缺工具就明确报错，绝不生成占位 PDF**。
 *
 * 用法：
 *   node scripts/build_manuals_pdf.js               # 全部手册
 *   node scripts/build_manuals_pdf.js --only=gates-101
 *   CHROME_PATH=<浏览器路径> node scripts/build_manuals_pdf.js
 *
 * 顺序（一步做完）：
 *   1. 先跑 build_manuals，确保 HTML 是最新的
 *   2. 逐本转 PDF 到 site/manuals-pdf/<slug>.pdf
 *   3. 再跑一次 build_manuals，让页面上的「下载 PDF」链接出现
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SITE = path.join(ROOT, 'site');
const MANUALS = path.join(ROOT, 'manuals');
const OUT = path.join(SITE, 'manuals-pdf');
const ONLY = (process.argv.find((a) => a.startsWith('--only')) || '').split('=')[1] || '';

/** 候选浏览器：环境变量优先，然后按平台常见安装路径 */
function findBrowser() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const cands = [];
  if (process.platform === 'win32') {
    const roots = [process.env['PROGRAMFILES'], process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
      .filter(Boolean);
    for (const r of roots) {
      cands.push(path.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      cands.push(path.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      cands.push(path.join(r, 'Chromium', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    cands.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    cands.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    cands.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    for (const c of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium']) {
      cands.push(c);
    }
  }
  return cands.find((p) => fs.existsSync(p)) || null;
}

function runNode(script, args = []) {
  const r = spawnSync(process.execPath, [path.join(ROOT, script), ...args], { cwd: ROOT, stdio: 'inherit' });
  return r.status === 0;
}

const browser = findBrowser();
if (!browser) {
  console.error('✗ 找不到 Chrome / Edge / Chromium —— 无法生成 PDF。');
  console.error('  设 CHROME_PATH 指向浏览器可执行文件，或先跑 `npm run manuals` 只要网页版。');
  console.error('  本脚本不生成占位 PDF。');
  process.exit(1);
}
console.log(`浏览器：${browser}`);

// 1. 先确保 HTML 最新
if (!runNode('scripts/build_manuals.js')) {
  console.error('✗ build_manuals 失败，PDF 不生成');
  process.exit(1);
}

const books = fs.readdirSync(MANUALS, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name)
  .filter((n) => fs.existsSync(path.join(MANUALS, n, 'manual.json')))
  .filter((n) => !ONLY || n === ONLY)
  .sort();

if (!books.length) {
  console.error(ONLY ? `✗ 没有手册 ${ONLY}` : '✗ manuals/ 下没有手册');
  process.exit(1);
}

fs.mkdirSync(OUT, { recursive: true });
const profile = path.join(process.env.LOCALAPPDATA || process.env.TMPDIR || '/tmp', 'manual-pdf-profile');

let failed = 0;
/** 记录每本 PDF 对应的源文件指纹 —— check_manuals.js 用它判「PDF 是否过期」 */
const MANIFEST_PATH = path.join(OUT, 'manifest.json');
const prev = fs.existsSync(MANIFEST_PATH) ? JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8')) : { books: {} };
// 不记生成时间：浏览器每次输出都不同（含时间戳），记日期只会让 manifest 天天变。
const manifest = { browser: path.basename(browser), books: {} };
const sha256 = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

let skipped = 0;
for (const slug of books) {
  const html = path.join(SITE, `manual-${slug}.html`);
  if (!fs.existsSync(html)) {
    console.error(`✗ 缺页面 ${path.relative(ROOT, html)} —— 先跑 build_manuals`);
    failed += 1;
    continue;
  }
  const pdf = path.join(OUT, `${slug}.pdf`);
  const mdP = path.join(MANUALS, slug, 'index.md');
  const mjP = path.join(MANUALS, slug, 'manual.json');
  const mdSha = sha256(mdP);
  const mjSha = sha256(mjP);
  const rec = prev.books?.[slug];
  // 增量：源指纹没变就不重出 —— 浏览器每次输出都带时间戳，无谓重出只会制造 diff 噪音
  if (rec && rec.index_md === mdSha && rec.manual_json === mjSha
      && fs.existsSync(pdf) && fs.statSync(pdf).size > 10 * 1024) {
    manifest.books[slug] = rec;
    console.log(`= ${slug}.pdf  源未变，跳过`);
    skipped += 1;
    continue;
  }
  const toUrl = (p) => `file:///${p.replace(/\\/g, '/').replace(/^\/+/, '')}`;
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--no-pdf-header-footer',
    `--user-data-dir=${profile}`,
    `--print-to-pdf=${pdf}`,
    toUrl(html),
  ];
  const r = spawnSync(browser, args, { encoding: 'utf8', timeout: 120000 });
  const ok = fs.existsSync(pdf) && fs.statSync(pdf).size > 10 * 1024;
  if (!ok) {
    failed += 1;
    console.error(`✗ ${slug} 生成失败（exit ${r.status}）`);
    console.error((r.stderr || '').split('\n').filter((l) => l.includes('ERROR') || l.includes('Failed')).slice(0, 3).join('\n'));
    continue;
  }
  const kb = Math.round(fs.statSync(pdf).size / 1024);
  manifest.books[slug] = { index_md: mdSha, manual_json: mjSha, bytes: fs.statSync(pdf).size };
  console.log(`✓ ${slug}.pdf  ${kb} KB`);
}

fs.writeFileSync(path.join(OUT, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`✓ manifest.json（${Object.keys(manifest.books).length} 条指纹）`);

// 3. 再跑一次，让「下载 PDF」链接出现
runNode('scripts/build_manuals.js');

if (failed) {
  console.error(`\n✗ ${failed} 本失败`);
  process.exit(1);
}
console.log(`\n✓ ${books.length} 本手册：重出 ${books.length - skipped} · 跳过 ${skipped}（源未变）`);
