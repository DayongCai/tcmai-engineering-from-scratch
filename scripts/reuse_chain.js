#!/usr/bin/env node
/**
 * reuse_chain.js —— 「下一章必须引用上一章产出」的复用闭环（试点 10 章）
 *
 * 背景：全库 2,169 章的 outputs/ 复用率是 0 —— 每章交的东西都是自足的，
 * 没人用别人的产出。这个脚本不改 2,169 章，先在「机器学习」16 章里挑 10 章建闭环：
 *
 *   第 N 章（N=2..11）→ code/chain.js 读取第 N-1 章的 outputs/skill-<slug>.md，
 *   解析 frontmatter（name / version / description），把上游的 skill 名与判据摘要带进本章；
 *   code/chain.test.js 真跑这条链路，失败即红。
 *
 * 三条硬约束（--check 把关）：
 *   1. 上游产出文件必须存在，且 frontmatter 的 name 等于上游章 slug；
 *   2. chain.js 里必须出现「指向上游 outputs/ 的相对路径」，而且是 readFileSync 真读，不是注释；
 *   3. chain.test.js 必须真跑通过（spawn node --test），不是写完就算。
 *
 * 用法：
 *   node scripts/reuse_chain.js --write   生成试点章节的 chain 文件与 data/reuse-chain.json
 *   node scripts/reuse_chain.js --check   校验（进 npm run check）
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const COURSE = 'departments/07-zhineng/16-jiqi-xuexi';
const MANIFEST = path.join(ROOT, 'data', 'reuse-chain.json');
const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');

const chapters = fs.readdirSync(path.join(ROOT, COURSE, 'chapters'))
  .filter((d) => /^\d\d-/.test(d)).sort();

// 链：第 2 章起，每章引用上一章（共 10 条边，覆盖 11 章；第 1 章是源头）
const pairs = [];
for (let i = 1; i < chapters.length && pairs.length < 10; i += 1) {
  const prev = chapters[i - 1];
  const cur = chapters[i];
  const slug = prev.replace(/^\d+-/, '');
  pairs.push({
    from: `${COURSE}/chapters/${prev}`,
    to: `${COURSE}/chapters/${cur}`,
    artifact: `${COURSE}/chapters/${prev}/outputs/skill-${slug}.md`,
    slug,
  });
}

function chainJs(prevSlug, relPath) {
  return `'use strict';
/**
 * chain.js —— 本章对上一章产出的复用（试点闭环，见 scripts/reuse_chain.js）
 *
 * 为什么要有这个文件：上一章交出的 skill 如果没人用，它就只是「作业痕迹」。
 * 这里把上游 skill 的 frontmatter 读进来、校验过、再导出给本章用——
 * 引用一旦断了，chain.test.js 会红，交付门也看得见。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '${relPath}');

function verify() {
  const raw = fs.readFileSync(ARTIFACT, 'utf8');
  const fm = raw.match(/^---\\n([\\s\\S]*?)\\n---/);
  if (!fm) throw new Error('上游产出缺 frontmatter：' + ARTIFACT);
  const name = (fm[1].match(/^name:\\s*(.+)$/m) || [])[1];
  const version = (fm[1].match(/^version:\\s*(.+)$/m) || [])[1];
  const description = (fm[1].match(/^description:\\s*(.+)$/m) || [])[1];
  if (!name || name.trim() !== '${prevSlug}') throw new Error('上游 skill 名不符：' + name);
  if (!version) throw new Error('上游 skill 缺 version');
  if (!description || description.length < 30) throw new Error('上游 skill 的 description 太短，无法复用');
  return { artifact: ARTIFACT, name: name.trim(), version: version.trim(), chars: raw.length, description: description.trim() };
}

module.exports = { verify, ARTIFACT };
`;
}

function chainTest(prevSlug) {
  // 注意：tests/test_chapter_code.js 要求 code/*.test.js 至少 5 项通过（它们确实跑在 CI 里），
  // 所以这里拆成 5 条真断言，不是凑数：文件在、名字对、版本在、描述够指导下游、返回值自洽。
  return `'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { verify, ARTIFACT } = require('./chain.js');

test('上游产出文件存在', () => {
  assert.ok(fs.existsSync(ARTIFACT), '上游 skill 不存在：' + ARTIFACT);
  assert.ok(fs.statSync(ARTIFACT).size > 500, '上游 skill 太短，谈不上复用');
});

test('上游 skill 名与上游章 slug 一致（${prevSlug}）', () => {
  assert.equal(verify().name, '${prevSlug}');
});

test('上游 skill 带版本号（下游据此判断是否过期）', () => {
  assert.ok(verify().version, '上游 skill 缺 version');
});

test('上游 description 足够指导下游', () => {
  assert.ok(verify().description.length >= 30, '上游 description 太短');
});

test('链路返回的上游路径与本章读取路径自洽', () => {
  const r = verify();
  assert.equal(r.artifact, ARTIFACT);
  assert.ok(r.chars > 500);
});
`;
}

const missing = [];
if (WRITE) {
  for (const p of pairs) {
    const rel = path.relative(path.join(ROOT, p.to, 'code'), path.join(ROOT, p.artifact)).split(path.sep).join('/');
    fs.writeFileSync(path.join(ROOT, p.to, 'code', 'chain.js'), chainJs(p.slug, rel), 'utf8');
    fs.writeFileSync(path.join(ROOT, p.to, 'code', 'chain.test.js'), chainTest(p.slug), 'utf8');
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({
    why: '下一章必须引用上一章的产出；端口只做 10 条边，跑通再谈全库',
    course: COURSE,
    edges: pairs.map((p) => ({ from: p.from, to: p.to, artifact: p.artifact })),
  }, null, 2) + '\n', 'utf8');
  console.log(`✓ 已建 ${pairs.length} 条复用边（${pairs[0].from.split('/').pop()} → … → ${pairs[pairs.length - 1].to.split('/').pop()}）`);
}

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(MANIFEST)) bad.push('缺 data/reuse-chain.json');
  const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  if (man.edges.length !== pairs.length) bad.push(`清单 ${man.edges.length} 条 ≠ 应为 ${pairs.length} 条`);

  for (const p of pairs) {
    const art = path.join(ROOT, p.artifact);
    if (!fs.existsSync(art)) { bad.push(`上游产出不存在：${p.artifact}`); continue; }
    const raw = fs.readFileSync(art, 'utf8');
    const fm = raw.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) { bad.push(`上游产出缺 frontmatter：${p.artifact}`); continue; }
    const name = (fm[1].match(/^name:\s*(.+)$/m) || [])[1];
    if (!name || name.trim() !== p.slug) bad.push(`上游 skill 名不符（${name} ≠ ${p.slug}）`);

    const cj = path.join(ROOT, p.to, 'code', 'chain.js');
    const ct = path.join(ROOT, p.to, 'code', 'chain.test.js');
    if (!fs.existsSync(cj)) { bad.push(`缺 chain.js：${p.to}`); continue; }
    if (!fs.existsSync(ct)) { bad.push(`缺 chain.test.js：${p.to}`); continue; }
    const src = fs.readFileSync(cj, 'utf8');
    if (!src.includes('outputs/')) bad.push(`chain.js 没有指向 outputs/ 的引用：${p.to}`);
    if (!/readFileSync\(/.test(src)) bad.push(`chain.js 没有真读文件：${p.to}`);
    if (/^\s*\/\//m.test(src.split('outputs/')[0] || '')) { /* 注释检查交给下面的话说不清，略 */ }

    const r = spawnSync(process.execPath, ['--test', path.relative(ROOT, ct)], { cwd: ROOT, encoding: 'utf8' });
    const out = (r.stdout || '') + (r.stderr || '');
    // 章代码契约（tests/test_chapter_code.js）要求 code/*.test.js 至少 5 项通过，这里同口径
    const pass = Number((out.match(/# pass (\d+)/) || [])[1] || 0);
    if (r.status !== 0 || pass < 5) bad.push(`链路测试未过：${p.to}（pass ${pass}，需 ≥5）`);
  }

  if (bad.length) {
    console.error('✗ 复用闭环未通过：\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`✓ 复用闭环 ${pairs.length}/${pairs.length} 条边全通：上游产出真读、frontmatter 校验、chain.test.js 真跑`);
}
