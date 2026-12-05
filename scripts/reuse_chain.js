#!/usr/bin/env node
/**
 * reuse_chain.js —— 「下一章承接上一章判据」的闭环（试点 10 章）
 *
 * v1 只读 frontmatter（文件在不在），那是形式。v2 要求**内容承接**：
 *   · 从上一章 outputs/skill-<slug>.md 的 `## 核心判据` 里取一条判据原文；
 *   · 把它逐字写进本章 docs/zh.md 的 `## 承接上一章` 一节，并说明本章怎么用它；
 *   · chain.js 注册这条判据（逐字），chain.test.js 断言「本章正文里真的逐字有它」。
 * 上游改一个字，下游测试就红——这才叫承接，而不是 import 一下。
 *
 * 用法：
 *   node scripts/reuse_chain.js --write   写入 docs 承接节 + 重新生成 chain.*（幂等）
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

// 每条边：取上一章核心判据的第几条（0 基），以及本章承接句（人写，不做自动推断）
const PLAN = [
  { idx: 4, use: '本章的划分、交叉验证与留出法，正是为了给出「训练集之外的数」。' },
  { idx: 1, use: '本章在做标准化这类需要拟合的预处理之前先切分，避免把全量数据的参数带进训练集。' },
  { idx: 1, use: '本章把「树能不能外推」摆到台面上：树给的是分段常数，外推到新区间不成立。' },
  { idx: 4, use: '本章把容量控制落在层数与宽度上，而不是换激活函数。' },
  { idx: 2, use: '本章的核技巧正是把「假设空间太小」换个坐标系解决。' },
  { idx: 2, use: '与凸二次规划的唯一解不同，本章的后验取决于先验，没有唯一答案。' },
  { idx: 1, use: '与朴素贝叶斯把特征当独立不同，本章要求基学习器的误差不相关：两者都是「独立性越强，合起来越准」的思路，但独立的对象不同。' },
  { idx: 2, use: '上一章的 ρ 不由模型数量决定；本章的簇数 k 也不是越多越好，选 k 要回到数据结构的判据，而不是靠数量堆。' },
  { idx: 1, use: '上一章提醒聚类指标偏好某种几何形状；本章的 PCA 同样是一种偏好——只找方差最大的线性方向，对非线性结构视而不见。' },
  { idx: 3, use: '本章的特征选择只保留对目标有用的特征：降维求保真，选择求有用。' },
  // 11→16：补齐后半程（原试点只到 11 章）
  { idx: 0, use: '上一章提醒逐个评估会忽略组合；本章的假设空间规模说的正是「组合有多少种」——组合越多，泛化界越松，这条线在两章是同一个量。' },
  { idx: 5, use: '上一章说扩大假设空间只付线性代价；本章用未标注数据换的不是空间，而是对空间的约束，代价是那三条假设必须成立。' },
  { idx: 4, use: '上一章说未标注数据会放大模型的错误；本章把同一风险落到结构上：图的边画错，局部马尔可夫假设就会把错误放大成系统性偏差。' },
  { idx: 5, use: '上一章说推断难度由连通密度决定；本章同理——规则集的复杂度不由条数决定，由覆盖与冲突决定，所以修剪比生长重要。' },
  { idx: 5, use: '上一章说修剪比生长重要；本章把同一条经验挪到目标函数上：奖励设计错了，再好的算法也只是把错的目标学得更准。' },
];

const chapters = fs.readdirSync(path.join(ROOT, COURSE, 'chapters')).filter((d) => /^\d\d-/.test(d)).sort();
const readings = [];
for (let i = 1; i < chapters.length && readings.length < PLAN.length; i += 1) {
  const prev = chapters[i - 1];
  const cur = chapters[i];
  const prevSlug = prev.replace(/^\d+-/, '');
  const skillPath = `${COURSE}/chapters/${prev}/outputs/skill-${prevSlug}.md`;
  const text = fs.readFileSync(path.join(ROOT, skillPath), 'utf8');
  const m = text.match(/##\s*核心判据\s*\n([\s\S]*?)(?=\n##\s|$)/);
  const criteria = m ? m[1].split('\n').map((l) => l.replace(/^-\s*/, '').trim()).filter((l) => l) : [];
  const plan = PLAN[readings.length];
  const criterion = criteria[plan.idx];
  if (!criterion) throw new Error(`取不到判据：${skillPath} 第 ${plan.idx} 条`);
  readings.push({
    from: `${COURSE}/chapters/${prev}`,
    to: `${COURSE}/chapters/${cur}`,
    artifact: skillPath,
    prevSlug,
    criterion,
    use: plan.use,
  });
}

function chainJs(r, relPath) {
  return `'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（试点闭环，见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '${relPath}');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（${r.prevSlug}）的核心判据，逐字
const INHERITED = ${JSON.stringify({ criterion: r.criterion, use: r.use }, null, 2)};

function upstreamCriteria() {
  const raw = fs.readFileSync(ARTIFACT, 'utf8');
  const m = raw.match(/##\\s*核心判据\\s*\\n([\\s\\S]*?)(?=\\n##\\s|$)/);
  if (!m) throw new Error('上游 skill 缺「核心判据」节：' + ARTIFACT);
  return m[1].split('\\n').map((l) => l.replace(/^-\\s*/, '').trim()).filter(Boolean);
}

function verify() {
  const criteria = upstreamCriteria();
  const doc = fs.readFileSync(DOC, 'utf8');
  return {
    artifact: ARTIFACT,
    criteriaCount: criteria.length,
    criterion: INHERITED.criterion,
    upstreamHasIt: criteria.includes(INHERITED.criterion),
    docHasIt: doc.includes(INHERITED.criterion),
    docHasUse: doc.includes(INHERITED.use),
    docHasSection: /##\\s*承接上一章/.test(doc),
  };
}

module.exports = { verify, upstreamCriteria, INHERITED, ARTIFACT, DOC };
`;
}

function chainTest(r) {
  return `'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { verify, upstreamCriteria, INHERITED } = require('./chain.js');

test('上游 skill 有「核心判据」节且不少于 3 条', () => {
  const cs = upstreamCriteria();
  assert.ok(cs.length >= 3, '上游判据只有 ' + cs.length + ' 条');
});

test('本章承接的判据逐字来自上一章（${r.prevSlug}）', () => {
  assert.ok(verify().upstreamHasIt, '上游已无这条判据，承接失效：' + INHERITED.criterion);
});

test('本章正文逐字写着这条判据', () => {
  assert.ok(verify().docHasIt, '本章 docs/zh.md 里找不到承接的判据原文');
});

test('本章写明如何承接', () => {
  assert.ok(verify().docHasUse, '本章 docs/zh.md 里找不到承接说明');
});

test('本章有「承接上一章」一节', () => {
  assert.ok(verify().docHasSection, '本章 docs/zh.md 缺「## 承接上一章」');
});
`;
}

const SECTION_RE = /\n## 承接上一章\n[\s\S]*?(?=\n## |\s*$)/;

if (WRITE) {
  for (const r of readings) {
    const docPath = path.join(ROOT, r.to, 'docs', 'zh.md');
    let doc = fs.readFileSync(docPath, 'utf8');
    const block = `\n## 承接上一章\n\n上一章（\`${r.prevSlug}\`）的核心判据之一是：「${r.criterion}」。${r.use}\n`;
    if (SECTION_RE.test(doc)) doc = doc.replace(SECTION_RE, block);
    else doc = doc.replace(/\s*$/, '\n') + block;
    fs.writeFileSync(docPath, doc, 'utf8');

    const rel = path.relative(path.join(ROOT, r.to, 'code'), path.join(ROOT, r.artifact)).split(path.sep).join('/');
    fs.writeFileSync(path.join(ROOT, r.to, 'code', 'chain.js'), chainJs(r, rel), 'utf8');
    fs.writeFileSync(path.join(ROOT, r.to, 'code', 'chain.test.js'), chainTest(r), 'utf8');
  }
  fs.writeFileSync(MANIFEST, JSON.stringify({
    why: '下一章必须承接上一章一条核心判据（逐字入正文 + 承接说明），端口 10 条边',
    course: COURSE,
    edges: readings.map((r) => ({ from: r.from, to: r.to, artifact: r.artifact, criterion: r.criterion })),
  }, null, 2) + '\n', 'utf8');
  console.log(`✓ 已写入 ${readings.length} 条承接边（每条判据逐字入本章正文）`);
}

const AUDIT = process.argv.includes('--audit');
const REVIEW = path.join(ROOT, 'data', 'reuse-review.json');

if (AUDIT) {
  // 「承接句是否成立」机器判不了。这里只留两条**能站住**的机器信号，其余交人读：
  //   ① 长度 ≥18 汉字（排除空话）
  //   ② 与上游判据共享 ≥1 个二字实词（排除「毫无关联」）
  // 之前试过「后文衔接」「判据实词」，前者对文末小节恒为 0、后者按词块比对过严，
  // 结果 10 条全被标「需人读」——那种筛子等于没有，已删。
  const han = (t) => (String(t).match(/[\u4e00-\u9fa5]/g) || []).length;
  // 滑动窗口二元组。原来用 String.match(/[\u4e00-\u9fa5]{2}/g) 是**非重叠**切分，
  // 「凸二次规划」会被切成 凸二/次规/划，共享词因此严重偏低——实测把 5 条好句子误判成「无共享词」。
  const bigrams = (t) => {
    const out = new Set();
    for (const seg of String(t).match(/[\u4e00-\u9fa5]+/g) || []) {
      for (let i = 0; i + 1 < seg.length; i += 1) out.add(seg.slice(i, i + 2));
    }
    return out;
  };
  const review = fs.existsSync(REVIEW) ? JSON.parse(fs.readFileSync(REVIEW, 'utf8')) : { reviews: [] };
  const vmap = new Map((review.reviews || []).map((r) => [r.edge, r]));
  let flagged = 0;
  for (const r of readings) {
    const b1 = bigrams(r.use);
    const b2 = bigrams(r.criterion);
    const shared = [...b1].filter((x) => b2.has(x)).length;
    const long = han(r.use) >= 18;
    const signal = long && shared > 0;
    if (!signal) flagged += 1;
    const v = vmap.get(r.to);
    console.log(
      `${signal ? '·' : '⚑'} ${r.to.split('/').pop().padEnd(24)} ${String(han(r.use)).padStart(3)}字 与判据共享词 ${String(shared).padStart(2)}  ` +
      `${v ? `人判：${v.verdict}（${v.type}）` : '人判：—'}`,
    );
  }
  const reviewed = (review.reviews || []).length;
  console.log(`\n机器信号：${readings.length - flagged}/${readings.length} 条通过（长度≥18字 且 与判据有共享词）；⚑ = 需人读。`);
  console.log(`人读记录：${reviewed}/${readings.length} 条已判（data/reuse-review.json），判定类型：直承 / 对照 / 类比。`);
  process.exit(0);
}

const PROVE = process.argv.includes('--prove');

if (PROVE) {
  // 逐条给可核证据，两行一条：上游第几行的原文 == 判据；本章正文第几行逐字含「判据」并有承接句。
  const crypto = require('crypto');
  const lines = (f) => fs.readFileSync(f, 'utf8').split('\n');
  const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 10);
  let bad = 0;
  for (const r of readings) {
    const upFile = path.join(ROOT, r.artifact);
    const docFile = path.join(ROOT, r.to, 'docs', 'zh.md');
    const upLines = lines(upFile);
    const upIdx = upLines.findIndex((l) => l.replace(/^-\s*/, '').trim() === r.criterion);
    const docLines = lines(docFile);
    const docIdx = docLines.findIndex((l) => l.includes(`「${r.criterion}」`));
    const useIdx = docLines.findIndex((l) => l.includes(r.use));
    const ct = path.join(ROOT, r.to, 'code', 'chain.test.js');
    const out = spawnSync(process.execPath, ['--test', path.relative(ROOT, ct)], { cwd: ROOT, encoding: 'utf8' });
    const pass = Number((((out.stdout || '') + (out.stderr || '')).match(/# pass (\d+)/) || [])[1] || 0);
    const ok = upIdx >= 0 && docIdx >= 0 && useIdx >= 0 && pass >= 5 && out.status === 0;
    if (!ok) bad += 1;
    const name = r.to.split('/').pop();
    console.log(`${ok ? '✓' : '✗'} ${name}`);
    console.log(`   上游 ${r.artifact.split('/').slice(-3).join('/')}:${upIdx >= 0 ? upIdx + 1 : '—'}  sha ${sha(r.criterion)}  「${r.criterion.slice(0, 40)}${r.criterion.length > 40 ? '…' : ''}」`);
    console.log(`   本章 docs/zh.md:${docIdx >= 0 ? docIdx + 1 : '—'} ${docIdx >= 0 ? '逐字含该判据 ✓' : '找不到该判据 ✗'}；承接句 ${useIdx >= 0 ? 'L' + (useIdx + 1) : '—'}；chain.test.js ${pass} 项 pass`);
  }
  console.log(`\n证明：${readings.length - bad}/${readings.length} 条边满足「上游判据原文 == 本章正文逐字引用」；`);
  console.log('判据来源是上游 skill 的「## 核心判据」节；chain.js 里 frontmatter 解析出现次数 = ' +
    String(readings.reduce((n, r) => n + (fs.readFileSync(path.join(ROOT, r.to, 'code', 'chain.js'), 'utf8').match(/frontmatter/g) || []).length, 0)));
  process.exit(bad ? 1 : 0);
}

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(MANIFEST)) bad.push('缺 data/reuse-chain.json');
  else {
    const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    if (man.edges.length !== readings.length) bad.push(`清单 ${man.edges.length} 条 ≠ 应为 ${readings.length} 条`);
    readings.forEach((r, i) => {
      if (man.edges[i] && man.edges[i].criterion !== r.criterion) bad.push(`第 ${i + 1} 条判据与上游漂移`);
    });
  }

  // 人工判定必须齐全：机器验不了「承接句是否成立」，但可以验「有没有人签过字」。
  // 判定本身对不对由人负责；缺判定就不许合入——否则「人读」永远只是句口号。
  const review = fs.existsSync(REVIEW) ? JSON.parse(fs.readFileSync(REVIEW, 'utf8')) : { reviews: [] };
  const vmap = new Map((review.reviews || []).map((x) => [x.edge, x]));
  const OKV = new Set(['成立', '已改']);
  for (const r of readings) {
    const v = vmap.get(r.to);
    if (!v) bad.push(`缺人工判定：${r.to.split('/').pop()}`);
    else if (!OKV.has(v.verdict)) bad.push(`人工判定取值非法（${v.verdict}）：${r.to.split('/').pop()}`);
    else if (!['直承', '对照', '类比'].includes(v.type)) bad.push(`判定类型非法（${v.type}）：${r.to.split('/').pop()}`);
  }

  for (const r of readings) {
    const doc = fs.readFileSync(path.join(ROOT, r.to, 'docs', 'zh.md'), 'utf8');
    if (!doc.includes(r.criterion)) bad.push(`本章正文缺承接判据：${r.to}`);
    if (!doc.includes(r.use)) bad.push(`本章正文缺承接说明：${r.to}`);
    const ct = path.join(ROOT, r.to, 'code', 'chain.test.js');
    if (!fs.existsSync(ct)) { bad.push(`缺 chain.test.js：${r.to}`); continue; }
    const out = spawnSync(process.execPath, ['--test', path.relative(ROOT, ct)], { cwd: ROOT, encoding: 'utf8' });
    const txt = `${out.stdout || ''}${out.stderr || ''}`;
    const pass = Number((txt.match(/# pass (\d+)/) || [])[1] || 0);
    if (out.status !== 0 || pass < 5) bad.push(`承接测试未过：${r.to}（pass ${pass}，需 ≥5）`);
  }

  if (bad.length) {
    console.error('✗ 承接闭环未通过：\n  ' + bad.join('\n  '));
    process.exit(1);
  }
  console.log(`✓ 承接闭环 ${readings.length}/${readings.length} 条边全通：判据逐字来自上游、逐字入本章正文、chain.test.js 真跑、人工判定 ${readings.length}/${readings.length} 已签`);
}
