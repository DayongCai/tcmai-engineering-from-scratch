#!/usr/bin/env node
/**
 * scripts/check_root_hygiene.js —— 仓库整洁度门（根目录 + 全库跟踪文件）
 *
 * 为什么要有它：仓库里真的躺着过这些东西，而且**全部已被 git 跟踪**——
 *   · 5 个 0 字节文件，名字是 `(t.match(re)`、`c[x.title]`、`console.log(w+ +(t.match(new`、
 *     `k+ +v).join( · ))`、`s.includes(·)).length)`（`node -e "…" > 文件` 引号断裂的残骸）；
 *   · 13 个 `.ch5.txt`/`.d5.txt`/`.sel.txt` 一次性重定向产物；
 *   · `_tmp_01_ch9`、`_tmp_06_ch7`、`_tmp_lcz` 三个临时目录（共 85 个文件）。
 * 靠人眼在 1.2 万个文件里发现它们太晚，所以做成门。
 *
 * 三层判据（任一不满足即 exit 1）：
 *   A. 根目录只允许 ALLOW 名单里的名字（新增要入库的文件必须显式登记，逼一次决定）；
 *   B. 根目录不许出现空格/括号/中点等 shell 事故特征名，也不许放日志与媒体派生物；
 *   C. **全库已跟踪文件**里不许有：事故特征名、`*.log/*.tmp/*.bak/*.orig/*.rej/*.swp`、
 *      `.DS_Store`、`Thumbs.db`，以及 `_tmp`/`.tmp_` 开头的临时目录内容。
 *
 * 只看「已跟踪」：本机未入库的缓存（node_modules、scratch、.cache）本来就不该进这道门。
 *
 * 用法：
 *   node scripts/check_root_hygiene.js            # 全量
 *   node scripts/check_root_hygiene.js --quiet    # 只在出错时输出
 *   node scripts/check_root_hygiene.js --root-only  # 只查根目录（CI 快路径）
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const QUIET = process.argv.includes('--quiet');
const ROOT_ONLY = process.argv.includes('--root-only');

/** 允许出现在根目录的名字（新增必须登记） */
const ALLOW = new Set([
  // 元信息
  '.gitattributes', '.github-token.example', '.gitignore', '.github',
  'LICENSE', 'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'FORKING.md',
  'OPENVIKING.md', 'ROADMAP.md', 'PORTING.md', 'ARCHITECTURE.md', 'VIDEO-LESSONS.md',
  'package.json', '补源约定.md',
  // 手写源（不是生成物：curriculum.json 是单一事实来源，另两份渲染各自的 md）
  'curriculum.json', 'architecture.json', 'porting-map.json',
  // 生成物统一落点（内容见下面的 DIST_ALLOW）
  'dist',
  // 内容与代码
  'assets', 'data', 'departments', 'docs', 'glossary', 'learning-paths', 'outputs',
  'platform', 'scripts', 'site', 'sources', 'standards', 'templates', 'tests', 'textbooks',
  // 本机目录（.gitignore 已排除，但会出现在磁盘上）
  '.git', '.cache', '.refcache', '.tmp', 'node_modules', 'scratch', 'tmp',
  // 本机凭据（.gitignore 已排除；只允许存在，内容绝不入库、也不被任何脚本读取）
  '.github-token',
]);

/** dist/ 里允许出现的生成物（新增生成物必须在此登记，否则根目录的整洁只是搬了家） */
const DIST_ALLOW = new Set([
  'README.md',            // 说明：dist 里全部是生成物
  'catalog.json',         // scripts/build_catalog.js
  'dashboard.html',       // scripts/build_dashboard.js
  'content-board.html',   // scripts/build_content_board.js
  'textbook-board.html',  // scripts/build_textbook_board.js
  'kt-history.html',      // scripts/build_kt_history_html.py
]);

/** 根目录禁止的扩展名 */
const BAD_EXT = /\.(log|mp4|mp3|wav|png|jpg|jpeg|gif|webm|zip|tar|gz|tmp)$/i;
/** 根目录：事故特征更严（空格、半角括号、方括号、花括号、中点都算） */
const BAD_NAME = /[ ()[\]{}·]/;
/**
 * 全库范围只认「代码特征」，不认中文标题里的空格与全角括号。
 * 实测误报源：`零基础学 AI.md`、`黄帝内经全文（素问81篇 · 灵枢81篇）.md` 这类是**人读交付物**，
 * 名字里有空格和 ×/·/（） 都正常；真正的事故名长这样：
 *   `(t.match(re)`、`c[x.title]`、`console.log(w+ +(t.match(new`、`k+ +v).join( · ))`。
 * 所以只在出现半角括号/方括号/花括号、`=>`、`+=`、`.match(`、`.join(`、`.includes(`、`console.` 时判红。
 */
const CODE_SMELL = /[()[\]{}]|=>|\+=|&&|\|\||\.match\(|\.join\(|\.includes\(|console\./;
/** 全库范围禁止出现的一次性文件 */
const JUNK_FILE = /(^|\/)(\.DS_Store|Thumbs\.db|.*\.(log|tmp|bak|orig|rej|swp))$/i;
/** 全库范围禁止出现的临时目录 */
const JUNK_DIR = /(^|\/)(_tmp[^/]*|\.tmp_[^/]*)($|\/)/;

const problems = [];

/* ── A/B：根目录 ── */
const entries = fs.readdirSync(ROOT, { withFileTypes: true });
for (const e of entries) {
  const name = e.name;
  if (ALLOW.has(name)) continue;
  const why = ['未在 ALLOW 名单登记'];
  if (BAD_NAME.test(name)) why.push('名字含空格/括号/中点（shell 重定向事故特征）');
  if (BAD_EXT.test(name)) why.push('根目录不许放日志/媒体等派生物');
  problems.push(`根目录${e.isDirectory() ? '目录' : '文件'} ${JSON.stringify(name)} —— ${why.join('；')}`);
}

/* ── A2：dist/ 只放登记过的生成物 ── */
const distDir = path.join(ROOT, 'dist');
if (fs.existsSync(distDir)) {
  for (const e of fs.readdirSync(distDir, { withFileTypes: true })) {
    if (DIST_ALLOW.has(e.name)) continue;
    problems.push(`dist/ 出现未登记的${e.isDirectory() ? '目录' : '文件'} ${JSON.stringify(e.name)} —— 生成物要么在此登记，要么放到该去的地方（数据/正文/脚本）`);
  }
}

/* ── C：全库已跟踪文件 ── */
if (!ROOT_ONLY) {
  let tracked = [];
  try {
    tracked = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
      .split('\0')
      .filter(Boolean);
  } catch {
    console.error('⬚ 读不到 git 索引（不是 git 仓库？）—— 跳过全库扫描，只查根目录');
  }
  const seen = new Set();
  for (const rel of tracked) {
    // 已 `git rm` 但尚未提交的路径仍留在索引里；它们已经从磁盘消失，不该再判红
    if (!fs.existsSync(path.join(ROOT, rel))) continue;
    let bad = null;
    if (JUNK_FILE.test(rel)) bad = '一次性/临时文件';
    else if (JUNK_DIR.test(rel)) bad = '临时目录内容';
    else if (!/\/sources\//.test(rel)) {
      // sources/ 下是**外部原件**（xlsx/ppt/pdf 等），文件名必须保持来源原样，
      // 含半角括号也不能改名（改了就与出处 sha 对不上）；例：qhzy-黄帝内经(通读注释版).xlsx
      const base = rel.split('/').pop();
      if (CODE_SMELL.test(base)) bad = '名字含代码标点（shell 重定向事故特征）';
    }
    if (bad && !seen.has(rel)) {
      seen.add(rel);
      problems.push(`${bad}（已入库）${rel}`);
    }
  }
}

if (!problems.length) {
  if (!QUIET) {
    console.log(`✅ 仓库整洁度：根目录 ${entries.length} 个条目全部在册` + (ROOT_ONLY ? '' : ' · 全库已跟踪文件无事故命名/临时文件'));
  }
  process.exit(0);
}

// 同类问题会成片出现（一次事故能留几十个文件），先按类型聚合并给出前若干条
const grouped = new Map();
for (const p of problems) {
  const key = p.split('（已入库）')[0];
  if (!grouped.has(key)) grouped.set(key, []);
  grouped.get(key).push(p);
}
console.error(`✗ 整洁度门未通过：${problems.length} 项`);
for (const [key, list] of grouped) {
  console.error(`   [${key}] ${list.length} 项`);
  for (const one of list.slice(0, 5)) console.error(`      ${one}`);
  if (list.length > 5) console.error(`      … 另有 ${list.length - 5} 项`);
}
console.error('\n处理办法：');
console.error('  · 临时文件/事故文件：`git rm --cached` 后删除，或移进 scratch/（已 gitignore）；');
console.error('  · 真要入库的新文件：在 scripts/check_root_hygiene.js 的 ALLOW 里登记，并在 CONTRIBUTING.md 写明用途。');
process.exit(1);
