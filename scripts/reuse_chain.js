#!/usr/bin/env node
/**
 * reuse_chain.js —— 「下一章承接上一章判据」的闭环（多课）
 *
 * 机制（v2，内容承接，不是读 frontmatter）：
 *   · 从上一章 outputs/skill-<slug>.md 的 `## 核心判据` 里取一条判据原文；
 *   · 逐字写进本章 docs/zh.md 的 `## 承接上一章`，并写明本章怎么用它（人写）；
 *   · chain.js 注册该判据（逐字），chain.test.js 五项断言；
 *   · data/reuse-review.json 记录人工判定（成立/已改 + 直承/对照/类比），门强制要求齐全。
 *
 * 用法：
 *   node scripts/reuse_chain.js --write    写入承接节 + 生成 chain.*（幂等）
 *   node scripts/reuse_chain.js --check    三个门（进 npm run check）
 *   node scripts/reuse_chain.js --prove    逐条打证据：上游行号/摘要、本章行号、测试项数
 *   node scripts/reuse_chain.js --audit    机器筛（长度/共享词）+ 人判回显
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const MANIFEST = path.join(ROOT, 'data', 'reuse-chain.json');
const REVIEW = path.join(ROOT, 'data', 'reuse-review.json');
const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');
const PROVE = process.argv.includes('--prove');
const AUDIT = process.argv.includes('--audit');

// ── 课程配置：每条边取上一章「核心判据」的第几条（0 基）+ 本章承接句（人写） ──
const COURSES = [
  {
    path: 'departments/07-zhineng/16-jiqi-xuexi',
    plan: [
      { match: '在没见过的点上正确', use: '本章的划分、交叉验证与留出法，正是为了给出「训练集之外的数」。' },
      { match: '特征工程在全量数据上做完再切分', use: '本章在做标准化这类需要拟合的预处理之前先切分，避免把全量数据的参数带进训练集。' },
      { match: '线性模型的外推是线性外推', use: '本章把「树能不能外推」摆到台面上：树给的是分段常数，外推到新区间不成立。' },
      { match: '对最终形状的影响远小于', use: '本章把容量控制落在层数与宽度上，而不是换激活函数。' },
      { match: '线性模型的假设空间太小', use: '本章的核技巧正是把「假设空间太小」换个坐标系解决。' },
      { match: '这是一个凸二次规划', use: '与凸二次规划的唯一解不同，本章的后验取决于先验，没有唯一答案。' },
      { match: '各属性相互独立', use: '与朴素贝叶斯把特征当独立不同，本章要求基学习器的误差不相关：两者都是「独立性越强，合起来越准」的思路，但独立的对象不同。' },
      { match: '由数据与算法决定', use: '上一章的 ρ 不由模型数量决定；本章的簇数 k 也不是越多越好，选 k 要回到数据结构的判据，而不是靠数量堆。' },
      { match: '内部指标有一个致命局限', use: '上一章提醒聚类指标偏好某种几何形状；本章的 PCA 同样是一种偏好——只找方差最大的线性方向，对非线性结构视而不见。' },
      { match: '保留尽可能多的方差', use: '本章的特征选择只保留对目标有用的特征：降维求保真，选择求有用。' },
      { match: '逐个评估、忽略组合', use: '上一章提醒逐个评估会忽略组合；本章的假设空间规模说的正是「组合有多少种」。' },
      { match: '极不敏感', use: '上一章说假设空间是组合数；本章补一条更冷的判断：泛化界对假设空间大小极不敏感，多给假设并不自动换来更紧的界。' },
      { match: '假设越弱，方法越安全但收益越小', use: '上一章的第一条判据是「假设越弱，方法越安全但收益越小」；本章的概率图正是把结构假设写成显式的边——边画错，越安全的假设反而把错误锁进推理。' },
      { match: '局部马尔可夫性', use: '上一章说局部马尔可夫性靠「给定父节点」切开依赖；本章的规则学习靠加条件切分：加一个合取项就是加一个条件，覆盖与精度因此互换。' },
      { match: '覆盖增、精度降', use: '上一章说加一个合取项是「覆盖不增、精度不降」、取舍靠修剪；本章把同一条经验挪到目标函数上：奖励设计错了，再好的算法也只是把错的目标学得更准。' },
    ],
  },
  {
    path: 'departments/01-zhongyi/07-shanghanlun',
    plan: [
      { match: '只能当旁证', use: '上一章把记录分成「能当依据」与「只能当旁证」两级；本章把同一分级搬到六经框架上：提纲条能当依据，篇域标签只能当旁证。' },
      { match: '这个篇名在底本里只以目录行的形式出现', use: '上一章指出篇名可能只在目录里出现、正文未收；本章先做一张表，把「这批字要不要并进去」逐条判，判据的第三条是回检。' },
      { match: '分水岭（能当依据）', use: '上一章把条文分成「分水岭」与「佐证词」；本章沿用同一分层，把三承气判成三道门槛，而不是三档火力。' },
      { match: '注意三个层次', use: '上一章把三承气判成三道门槛；本章把同一份「不是必与」的谨慎挪到短语上——「与」与「或」一字之差，立证规则整个改掉。' },
      { match: '还要有「不该用什么」', use: '上一章要求判定输出也给出「不该用什么」；本章是它的极端情形：太阴能用的只有一条提纲，其余全是「不该当依据」的残片。' },
      { match: '能用的太阴条文只有', use: '上一章先清点太阴到底有几条可用条文；本章沿用同一动作，先把少阴 45 条的构成数清——13 条讲预后，不是讲方。' },
      { match: '不能用来做字句的定本', use: '上一章说外源能用来教结构、不能做定本；本章把同一分层写成三列：篇内原文、全库旁证、底本 0 命中。' },
      { match: '能当旁证（全库其他篇）', use: '上一章把厥阴条文分成篇内原文与全库旁证两列；本章处理两列叠加后的重复——同三条内容在三篇里各抄了一遍。' },
      { match: '两个明显偏斜', use: '上一章数出合病 29、并病 16 的极不均分布；本章继续在计数口径上做文章：支持度越高画像越糊，平均掩盖覆盖。' },
      { match: '排序对不对，取决于你输入了什么', use: '上一章指出排序对不对取决于输入了什么；本章把它变成可判的评测：有答案看排名，无答案看弃答。' },
      { match: '阈值不是一个数', use: '上一章说阈值不是一个数、是带口径的结论；本章把同一原则用到剂量上：克数必须带前提，拒绝给数也是结论。' },
    ],
  },
  {
    path: 'departments/01-zhongyi/10-zhongyi-neike-xue',
    plan: [
      { match: '病证症相互结合', use: '上一章把病、证、症定成三个不能互相替代的层次；本章的顺序就是照它排的：主症管病，兼症舌脉管证。' },
      { match: '病位是骨架，病性是填充', use: '上一章说病位是骨架、病性是填充；本章把这句话落成六份脏腑模板，每个模板先定位置再填性质。' },
      { match: '肺系的纲是恢复一个功能', use: '上一章给肺系定的纲是「恢复一个功能」；本章八个病全部按这条纲展开，所以病名不同而模板同一个。' },
      { match: '每一句定义都额外绑了一个非症状的维度', use: '上一章说病名靠「非症状的维度」区分；本章九病同轴，靠的正是病机刻度而不是症状清单。' },
      { match: '同一个模板的九次填写', use: '上一章说九病是同一模板的九次填写；本章换成一条通道上的九个卡点，模板没变，位置变了。' },
      { match: '受纳太过而腐熟不及', use: '上一章把九病摆在一条通道的卡点上；本章换成四层归位（气、血、水、风），同一思路：先定位置，再谈病名。' },
      { match: '不会从胁痛走到中风', use: '上一章说病与病之间有「走得通」与「走不通」两种关系；本章三条通道（水、溺、精）正是这条分界。' },
      { match: '同一条线的三个刻度', use: '上一章说三个病是同一条线的三个刻度；本章的 71 个证同样不是并列清单，键必须回到（病，证）。' },
      { match: '键必须是（病，证）二元组', use: '上一章把键定成（病，证）二元组；本章的结构假设与它相反，一套抽取器不可能两章都写好。' },
      { match: '一个列表里串了两条轴', use: '上一章说一个列表里串了两条轴；本章是同一问题的另一面——两类知识挂了同一个字段名，槽位同名而语义不同。' },
      { match: '两类知识挂了同一个字段名', use: '上一章说两类知识挂了同一个字段名；本章把它变成可枚举的要素：任意证候写成「病位 × 病性」的组合。' },
      { match: '三元组该写到多细', use: '上一章说三元组该写到多细；本章把三元组真的抽出来，并交代它为什么是下界而不是全量。' },
      { match: '完整链条的终点是', use: '上一章说链条的终点是药、不是效；本章再退一步：连「病」这一层在标准里也被压平了。' },
    ],
  },
  {
    path: 'departments/09-jichu/06-shengli-xue',
    plan: [
      { match: '三个动作：站在结构上', use: '上一章给的三步走法（站在结构上、问功能是什么、再问怎么实现），本章从膜到肌丝逐环落实。' },
      { match: '这条链的价值在于可追问', use: '上一章把功能写成一条可追问的链；本章把血液拆成材料—细胞—止血—判定四段，段与段之间同样可以问「断了会怎样」。' },
      { match: '稳定不靠', use: '上一章说稳定不靠「多造」、靠「造与毁相等」；本章的循环稳态同样不靠更强的泵，靠压差与阻力的平衡。' },
      { match: '先问它改的是压差还是阻力', use: '上一章的判据是「先问改的是压差还是阻力」；本章换成同一句式：先问改的是差值，还是面积与距离。' },
      { match: '驱动力一律是差值', use: '上一章把呼吸链归到「驱动力是差值」；本章的分泌、运动、吸收同样先问差值在哪一端。' },
      { match: '一条推动另一条', use: '上一章把机械与化学写成互推；本章的产热与散热是一进一出两条账，先问失衡在哪一头。' },
      { match: '调定点是一个「比较」的位置', use: '上一章把调节说成「比较」而不是「读数」；本章的肾排泄同样是比较：滤过、重吸收、分泌三项各自的差。' },
      { match: '排泄 = 滤过 + 分泌', use: '上一章纠正了一个加法（排泄不含重吸收）；本章纠正另一类错：把「谁作用于谁」记成「多少」。' },
      { match: '位置决定中介', use: '上一章说位置决定中介、中介决定时程；本章的神经通路同样是级数决定时程（突触延搁）。' },
      { match: '教材不给值，理由同第 2 章', use: '上一章重申了「不给值」的理由；本章的感觉器官最容易写成参数表，因此沿用同一条声明纪律。' },
    ],
  },
];

// ── 读取：逐课逐边抽判据 ─────────────────────────────────────
const readings = [];
for (const course of COURSES) {
  const chapters = fs.readdirSync(path.join(ROOT, course.path, 'chapters'))
    .filter((d) => /^\d\d-/.test(d)).sort();
  course.plan.forEach((p, i) => {
    const prev = chapters[i];
    const cur = chapters[i + 1];
    if (!prev || !cur) throw new Error(`章不够：${course.path} 需要第 ${i + 2} 章`);
    const prevSlug = prev.replace(/^\d+-/, '');
    const artifact = `${course.path}/chapters/${prev}/outputs/skill-${prevSlug}.md`;
    const text = fs.readFileSync(path.join(ROOT, artifact), 'utf8');
    const m = text.match(/##\s*核心判据\s*\n([\s\S]*?)(?=\n##\s|$)/);
    const criteria = m ? m[1].split('\n').map((l) => l.replace(/^-\s*/, '').trim()).filter(Boolean) : [];
    const criterion = p.match
      ? criteria.find((c) => c.includes(p.match))
      : criteria[p.idx];
    if (!criterion) throw new Error(`取不到判据：${artifact} 匹配「${p.match || '#' + p.idx}」`);
    readings.push({
      course: course.path,
      from: `${course.path}/chapters/${prev}`,
      to: `${course.path}/chapters/${cur}`,
      artifact, prevSlug, criterion, use: p.use,
    });
  });
}

function chainJs(r, relPath) {
  return `'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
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
// 注意：tests/test_chapter_code.js 要求 code/*.test.js 至少 5 项通过，这里五项都是真断言。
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
    why: '下一章必须承接上一章一条核心判据（逐字入正文 + 承接说明），人工判定齐全才许合入',
    courses: COURSES.map((c) => c.path),
    edges: readings.map((r) => ({ from: r.from, to: r.to, artifact: r.artifact, criterion: r.criterion })),
  }, null, 2) + '\n', 'utf8');
  console.log(`✓ 已写入 ${readings.length} 条承接边（${COURSES.length} 门课，每条判据逐字入本章正文）`);
}

if (AUDIT) {
  // 「承接句是否成立」机器判不了。这里只留两条能站住的信号，其余交人读：
  //   ① 长度 ≥18 汉字（排除空话）② 与上游判据共享 ≥1 个二字词（排除毫无关联）
  // 已删掉的信号：①「后文衔接」对文末小节恒为 0；②「判据实词」按词块比对过严。
  const han = (t) => (String(t).match(/[\u4e00-\u9fa5]/g) || []).length;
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
    const b1 = bigrams(r.use); const b2 = bigrams(r.criterion);
    const shared = [...b1].filter((x) => b2.has(x)).length;
    const long = han(r.use) >= 18;
    const signal = long && shared > 0;
    if (!signal) flagged += 1;
    const v = vmap.get(r.to);
    console.log(
      `${signal ? '·' : '⚑'} ${r.to.split('/').pop().padEnd(24)} ${String(han(r.use)).padStart(3)}字 共享词 ${String(shared).padStart(2)}  ` +
      `${v ? `人判：${v.verdict}（${v.type}）` : '人判：—'}`,
    );
  }
  console.log(`\n机器信号：${readings.length - flagged}/${readings.length} 条通过；⚑ = 需人读。人读记录：${(review.reviews || []).length}/${readings.length}。`);
  process.exit(0);
}

if (PROVE) {
  const crypto = require('crypto');
  const lines = (f) => fs.readFileSync(f, 'utf8').split('\n');
  const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 10);
  let bad = 0;
  for (const r of readings) {
    const upLines = lines(path.join(ROOT, r.artifact));
    const upIdx = upLines.findIndex((l) => l.replace(/^-\s*/, '').trim() === r.criterion);
    const docLines = lines(path.join(ROOT, r.to, 'docs', 'zh.md'));
    const docIdx = docLines.findIndex((l) => l.includes(`「${r.criterion}」`));
    const useIdx = docLines.findIndex((l) => l.includes(r.use));
    const ct = path.join(ROOT, r.to, 'code', 'chain.test.js');
    const out = spawnSync(process.execPath, ['--test', path.relative(ROOT, ct)], { cwd: ROOT, encoding: 'utf8' });
    const pass = Number((((out.stdout || '') + (out.stderr || '')).match(/# pass (\d+)/) || [])[1] || 0);
    const ok = upIdx >= 0 && docIdx >= 0 && useIdx >= 0 && pass >= 5 && out.status === 0;
    if (!ok) bad += 1;
    console.log(`${ok ? '✓' : '✗'} ${r.to.split('/').pop()}`);
    console.log(`   上游 ${r.artifact.split('/').slice(-3).join('/')}:${upIdx >= 0 ? upIdx + 1 : '—'}  sha ${sha(r.criterion)}  「${r.criterion.slice(0, 40)}${r.criterion.length > 40 ? '…' : ''}」`);
    console.log(`   本章 docs/zh.md:${docIdx >= 0 ? docIdx + 1 : '—'} ${docIdx >= 0 ? '逐字含该判据 ✓' : '找不到 ✗'}；承接句 ${useIdx >= 0 ? 'L' + (useIdx + 1) : '—'}；chain.test.js ${pass} 项 pass`);
  }
  console.log(`\n证明：${readings.length - bad}/${readings.length} 条边满足「上游判据原文 == 本章正文逐字引用」。`);
  process.exit(bad ? 1 : 0);
}

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(MANIFEST)) bad.push('缺 data/reuse-chain.json');
  else {
    const man = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
    if (man.edges.length !== readings.length) bad.push(`清单 ${man.edges.length} 条 ≠ 应为 ${readings.length} 条`);
    readings.forEach((r, i) => {
      if (man.edges[i] && man.edges[i].criterion !== r.criterion) bad.push(`第 ${i + 1} 条判据与上游漂移（${r.to.split('/').pop()}）`);
    });
  }

  // 人工判定必须齐全：机器验不了「承接句是否成立」，但能验「有没有人签过字」。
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
  console.log(`✓ 承接闭环 ${readings.length}/${readings.length} 条边全通（${COURSES.length} 门课）：判据逐字来自上游、逐字入本章正文、chain.test.js 真跑、人工判定已签`);
}
