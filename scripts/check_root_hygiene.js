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
 * 五层判据（任一不满足即 exit 1）：
 *   A. 根目录只允许 ALLOW 名单里的名字（新增要入库的文件必须显式登记，逼一次决定）；
 *   B. 根目录不许出现空格/括号/中点等 shell 事故特征名，也不许放日志与媒体派生物；
 *   C. **全库已跟踪文件**里不许有：事故特征名、`*.log/*.tmp/*.bak/*.orig/*.rej/*.swp`、
 *      `.DS_Store`、`Thumbs.db`，以及 `_tmp`/`.tmp_` 开头的临时目录内容；
 *   D. **`.gitignore` 不许被削弱**：下面 REQUIRED_IGNORES 里那几条必须仍在（有人删规则就等于
 *      给临时文件开了门，门禁却还全绿）；并且**不许有「已被忽略却仍被跟踪」的文件** ——
 *      `git add -f` 是临时文件溜进 main 的现实路径，`git ls-files -ci` 能当场揪出来；
 *   E. 根目录 `outputs/` 只许放登记过的三件索引（它同样是生成物，只是路径被站点与看板直接引用，
 *      所以留在原地而不是 dist/）。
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
  'package.json', 'requirements.txt', '补源约定.md',
  // 智能体入口（2026-12-22，P0 六件）：AGENTS.md 是规范入口（用户批准后落盘），llms.txt 是机器可读发现索引；skills/ 与 evals/ 是 skill 包与模型行为门
  'AGENTS.md',
  'llms.txt',
  // 手写源（不是生成物：curriculum.json 是单一事实来源，另两份渲染各自的 md）
  'curriculum.json', 'architecture.json', 'porting-map.json',
  // 生成物统一落点（内容见下面的 DIST_ALLOW）
  'dist',
  // 内容与代码
  'assets', 'data', 'departments', 'docs', 'glossary', 'learning-paths', 'outputs',
  'platform', 'scripts', 'site', 'sources', 'standards', 'templates', 'tests', 'textbooks',
  // MCP 服务（把仓内数据做成随身工具，见 mcp/pocket-manual/README.md）
  'mcp', 'skills', 'evals',
  // 工程手册（一本一目录，见 manuals/README.md；生成页落 site/)
  'manuals',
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

/** 根目录 outputs/ 里允许出现的索引三件（scripts/build_outputs_index.js 写） */
const OUTPUTS_ALLOW = new Set(['README.md', 'index.json', 'index.html']);

/**
 * `.gitignore` 里必须一直存在的规则。
 *
 * 为什么门禁要管这个文件：仓库整洁度的**全部**防线都建立在「这些东西被忽略」之上。
 * 删掉一行 `_tmp*` 规则，门禁 A–C 依然全绿（因为它只看已跟踪文件），下一次事故就没东西拦了。
 * 所以把「规则本身」也当成受保护资产 —— 想删规则，必须先改这个门，等于强制一次复核。
 */
const REQUIRED_IGNORES = [
  'node_modules/',
  '*.log',
  '.DS_Store',
  'build/',
  '_tmp*/',
  '.tmp*/',
  '.tmp/',
  'scratch/',
  'tmp/',
  '.cache/',
  '.refcache/',
  '.github-token',
];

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

/* ── A3：outputs/ 只放三件索引 ── */
const outputsDir = path.join(ROOT, 'outputs');
if (fs.existsSync(outputsDir)) {
  for (const e of fs.readdirSync(outputsDir, { withFileTypes: true })) {
    if (OUTPUTS_ALLOW.has(e.name)) continue;
    problems.push(`outputs/ 出现未登记的${e.isDirectory() ? '目录' : '文件'} ${JSON.stringify(e.name)} —— 这里只放 build_outputs_index.js 的索引三件；章节产出物写进 departments/**/chapters/**/outputs/`);
  }
}

/* ── D：`.gitignore` 不许被削弱 ── */
const giPath = path.join(ROOT, '.gitignore');
let giLines = [];
try {
  giLines = fs.readFileSync(giPath, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
} catch {
  problems.push('.gitignore 读不到 —— 整洁度的所有防线都靠它，缺文件等于门禁失效');
}
if (giLines.length) {
  const missing = REQUIRED_IGNORES.filter((p) => !giLines.includes(p));
  if (missing.length) {
    problems.push(`.gitignore 缺少受保护规则 ${missing.length} 条：${missing.join('、')} —— 删规则会静默放开临时文件（确需删除请先改 scripts/check_root_hygiene.js 的 REQUIRED_IGNORES）`);
  }
}

/* ── D2：被忽略却仍被跟踪（git add -f 的痕迹）── */
if (!ROOT_ONLY) {
  try {
    const forced = execFileSync('git', ['ls-files', '-ci', '--exclude-standard', '-z'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 })
      .split('\0')
      .filter(Boolean);
    for (const rel of forced) {
      problems.push(`已被 .gitignore 忽略却仍被跟踪（git add -f 的痕迹）${rel} —— 应 git rm --cached 并删除`);
    }
  } catch {
    // git 不可用或该版本不支持 -ci 组合：跳过，不误判
  }
}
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
    console.log(`✅ 仓库整洁度：根目录 ${entries.length} 个条目全部在册`
      + ` · outputs/ 只放索引三件`
      + ` · .gitignore 受保护规则 ${REQUIRED_IGNORES.length} 条全部在位`
      + (ROOT_ONLY ? '' : ' · 全库已跟踪文件无事故命名/临时文件 · 无 git add -f 痕迹'));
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
console.error('  · 临时文件/事故文件：`git rm --cached` 后删除，或移进仓库外的归档目录（scratch/ 与 tmp/ 已 gitignore，但根目录外更安全）；');
console.error('  · 真要入库的新文件：在 scripts/check_root_hygiene.js 的 ALLOW 里登记，并在 CONTRIBUTING.md 写明用途；');
console.error('  · 命中「已在忽略却仍被跟踪」：`git rm --cached <路径>`（保留磁盘副本）后提交；');
console.error('  · 命中「.gitignore 缺少受保护规则」：恢复该行，或在 REQUIRED_IGNORES 里显式删掉并说明理由。');
process.exit(1);
