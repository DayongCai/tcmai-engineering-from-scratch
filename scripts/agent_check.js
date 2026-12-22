#!/usr/bin/env node
/**
 * scripts/agent_check.js — 智能体「5 分钟开工」自检（P0）
 *
 *   npm run agent:check
 *
 * 一条命令回答：这台机器 / 这个检出，现在能不能按 docs/AGENT-ENTRY.md 开工？
 * 检查项：运行时（Node ≥22.5 + node:sqlite / Python ≥3.12 + openpyxl）、入口文件、
 * skill 包、行为门文件、派生数据（缺则给出补法命令）、MCP 自检（6/6）。
 * 退出码：0 = 可以开工；1 = 有硬项没就绪（逐条打印怎么补）。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const SKIP_DERIVED = argv.includes('--skip-derived');

let hard = 0;
let soft = 0;
const row = (kind, label, detail) => {
  const mark = kind === 'ok' ? '✓' : kind === 'todo' ? '•' : '✗';
  console.log(`${mark} ${label}${detail ? ' — ' + detail : ''}`);
  if (kind === 'bad') hard += 1;
  if (kind === 'todo') soft += 1;
};
const abs = (p) => path.join(ROOT, p);
const exists = (p) => fs.existsSync(abs(p));

console.log('═══ 智能体开工自检（AGENT-ENTRY.md 的「5 分钟」检查表）═══\n');

// ── 1. 运行时 ──
const [nMaj, nMin] = process.versions.node.split('.').map(Number);
const nodeOk = nMaj > 22 || (nMaj === 22 && nMin >= 5);
row(nodeOk ? 'ok' : 'bad', 'Node', `v${process.versions.node}（要 ≥22.5）`);
let sqliteOk = true;
try { require('node:sqlite'); } catch (e) { sqliteOk = false; }
row(sqliteOk ? 'ok' : 'bad', 'node:sqlite（FTS5）', sqliteOk ? '可用' : '不可用 —— 换 Node ≥22.5');

function findPython() {
  for (const cmd of ['python', 'python3', 'py']) {
    const r = spawnSync(cmd, ['-c', 'import sys; print(sys.version.split()[0])'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return { cmd, ver: r.stdout.trim() };
  }
  return null;
}
const py = findPython();
if (!py) {
  row('bad', 'Python', '找不到 python/python3/py —— 见 docs/QUICKSTART.md §5');
} else {
  const [a, b] = py.ver.split('.').map(Number);
  const pyOk = a > 3 || (a === 3 && b >= 12);
  row(pyOk ? 'ok' : 'bad', 'Python', `${py.cmd} ${py.ver}（要 ≥3.12）`);
  const ox = spawnSync(py.cmd, ['-c', 'import openpyxl; print(openpyxl.__version__)'], { encoding: 'utf8' });
  row(ox.status === 0 ? 'ok' : 'bad', 'openpyxl', ox.status === 0 ? `v${ox.stdout.trim()}` : '缺 —— python -m pip install -r requirements.txt');
}

// ── 2. 入口文件 ──
const ENTRY = [
  ['AGENTS.md', '规范入口（智能体 · 标准名）'],
  ['docs/AGENT-ENTRY.md', '规范入口（详细版）'],
  ['llms.txt', '机器可读发现索引'],
  ['docs/QUICKSTART.md', '环境与 117 步说明'],
  ['requirements.txt', 'Python 依赖表'],
  ['mcp/pocket-manual/server.js', '带注解 MCP 服务'],
  ['evals/cases.json', '模型行为门用例'],
  ['scripts/run_evals.js', '模型行为门 runner'],
  ['skills/README.md', 'skill 包说明'],
];
for (const [p, what] of ENTRY) row(exists(p) ? 'ok' : 'bad', p, what);

// ── 3. skill 包（每个 SKILL.md 必须带 name/description frontmatter）──
const skillsDir = abs('skills');
const skillDirs = fs.existsSync(skillsDir)
  ? fs.readdirSync(skillsDir, { withFileTypes: true }).filter((e) => e.isDirectory() && fs.existsSync(path.join(skillsDir, e.name, 'SKILL.md')))
  : [];
if (skillDirs.length < 3) {
  row('bad', 'skills/*/SKILL.md', `只有 ${skillDirs.length} 个（要 ≥3）`);
} else {
  let badFm = 0;
  for (const d of skillDirs) {
    const t = fs.readFileSync(path.join(skillsDir, d.name, 'SKILL.md'), 'utf8');
    if (!/^---\n[\s\S]*?\bname:\s*\S+[\s\S]*?\bdescription:\s*\S+[\s\S]*?\n---/m.test(t)) badFm += 1;
  }
  row(badFm ? 'bad' : 'ok', 'skills/*/SKILL.md', `${skillDirs.length} 个 skill${badFm ? `，${badFm} 个缺 frontmatter` : '（name/description 齐全）'}`);
}

// ── 4. 派生数据（不入库；缺则给出补法）──
const DERIVED = [
  ['data/icd11/term-index/meta.json', 'node scripts/icd11_client.js --ensure && node scripts/icd11_terms.js'],
  ['standards/semtensor/descriptions/dsu-descriptions.json', 'node scripts/build_dsu_descriptions.js'],
];
if (!SKIP_DERIVED) {
  for (const [p, fix] of DERIVED) {
    if (exists(p)) row('ok', p, '在盘');
    else row('todo', p, `缺 —— ${fix}`);
  }
  const matDir = abs('standards/materials');
  const contentJson = fs.existsSync(matDir)
    ? fs.readdirSync(matDir).filter((d) => fs.existsSync(path.join(matDir, d, 'content.json'))).length
    : 0;
  if (contentJson >= 13) row('ok', 'standards/materials/*/content.json', `${contentJson} 份`);
  else row('todo', 'standards/materials/*/content.json', `只有 ${contentJson} 份 —— node scripts/import_materials.js --from-sources`);
}

// ── 5. MCP 自检（6 件只读工具各打一次）──
const sel = spawnSync(process.execPath, [abs('mcp/pocket-manual/server.js'), '--selftest'], { cwd: ROOT, encoding: 'utf8' });
const selLine = (sel.stdout || '').trim().split('\n').filter(Boolean).pop() || '';
row(sel.status === 0 ? 'ok' : 'bad', 'MCP 自检（pocket-manual --selftest）', selLine || (sel.stderr || '').trim().slice(0, 160));

console.log('');
if (hard) {
  console.error(`✗ 开工自检未通过：${hard} 项硬缺${soft ? `（另有 ${soft} 条派生数据待补，命令已列在上）` : ''}`);
  process.exit(1);
}
if (soft) {
  console.log(`• 入口/运行时都就绪；还有 ${soft} 条派生数据待补（按上面的命令跑，约 1 分钟）。补完再跑一次本命令。`);
  process.exit(1);
}
console.log('✅ 5 分钟开工自检通过 —— 读 docs/AGENT-ENTRY.md §1，下一步：npm run check（无媒体加 TCMAI_NO_MEDIA=1）');
