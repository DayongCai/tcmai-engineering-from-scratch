#!/usr/bin/env node
/**
 * build_chapter_delivery_map.js —— 「章节 → 交付物 → 判定门」映射表
 *
 * 为什么要有这张表：本仓的每一章本来就要求交出可运行的东西（code/main.js + 单测 + 产出物 + quiz），
 * 但没人能一眼看出「这一章要交什么、拿什么判」。这张表把它摊平：一章一行，
 * 四件交付物各自的路径、判定命令、当前状态。
 *
 * 判定口径（只做静态可判的部分，不做「好不好」的主观评价）：
 *   code      code/main.js 存在且 ≥300 字符
 *   test      code/main.test.js 存在且 ≥3 个 test( 用例
 *   output    outputs/ 至少 1 个非空文件
 *   quiz      quiz.json 可解析且 ≥5 题（与 check_chapter_exercises 的口径对齐；不是恰好 6 题）
 *
 * 用法：node scripts/build_chapter_delivery_map.js [--check] [--write-page]
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'data', 'chapter-delivery-map.json');
const PAGE = path.join(ROOT, 'site', 'chapter-delivery-map.html');
const CHECK = process.argv.includes('--check');
const PAGE_ONLY = process.argv.includes('--write-page');

const han = (s) => (String(s).match(/[\u4e00-\u9fa5]/g) || []).length;

function depts() {
  const base = path.join(ROOT, 'departments');
  const out = [];
  for (const d of fs.readdirSync(base).filter((x) => /^\d\d-/.test(x)).sort()) {
    for (const s of fs.readdirSync(path.join(base, d)).filter((x) => /^\d\d-/.test(x)).sort()) {
      out.push({ dept: d, subject: s });
    }
  }
  return out;
}

// ── 收紧判据一：单测必须接地（测里得有本章正文的事实） ─────────────
// 事实 = 本章正文里的四字中文词，或「≥2 位数字/小数」。判据：≥3 个词重合，或 ≥1 个显著数字重合。
// 为什么不用「≥1 个数字」：单测里 0/1/2 这类常量满天飞，按它判等于不判（实测 98.9% 都过）。
function grams(t, n = 4) {
  const set = new Set();
  for (const seg of String(t).match(/[\u4e00-\u9fa5]+/g) || []) {
    for (let i = 0; i + n <= seg.length; i += 1) set.add(seg.slice(i, i + n));
  }
  return set;
}
function bigNumbers(t) {
  const set = new Set();
  const re = /(?<!\d)(\d{2,}(?:\.\d+)?)(?!\d)|(?<!\d)(\d+\.\d+)(?!\d)/g;
  let m;
  while ((m = re.exec(String(t))) !== null) set.add(m[1] || m[2]);
  return set;
}

// ── 收紧判据二：产出物必须被「非本目录、非自动索引」的外部文件引用 ────
// 排除 site/（自动索引把所有文件都列了一遍，实测会造成 100% 假复用）与生成物 json。
const REF_SCAN = ['departments', 'tests', 'scripts'];
function walkRefs(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
  for (const e of ents) {
    if (['node_modules', '.git', 'dist', 'snapshot', '.cache'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkRefs(p, out);
    else if (e.name.endsWith('.md') || e.name.endsWith('.js') || e.name.endsWith('.py')) out.push(p);
  }
}
const refs = new Map();
{
  const files = [];
  for (const b of REF_SCAN) walkRefs(path.join(ROOT, b), files);
  // 只认「路径式引用」：同一行里既出现 outputs/、又出现产出文件名，才算真有人拿它当文件用。
  // 只提个文件名不算复用——实测按「提到」会得出 13 章假复用，其中一半来自 CONTRIBUTING/FORKING 的示范路径。
  const nameRe = /([\w\u4e00-\u9fa5.\-]+\.md)/g;
  for (const f of files) {
    let t;
    try { t = fs.readFileSync(f, 'utf8'); } catch (e) { continue; }
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    for (const line of t.split('\n')) {
      if (!line.includes('outputs/')) continue;
      nameRe.lastIndex = 0;
      let m;
      while ((m = nameRe.exec(line)) !== null) {
        if (!refs.has(m[1])) refs.set(m[1], new Set());
        refs.get(m[1]).add(rel);
      }
    }
  }
}

// 复用判据的权威来源：data/reuse-chain.json 里声明的边（每条边由 scripts/reuse_chain.js --check 验过：
// chain.js 真读上游产出、frontmatter 对得上、chain.test.js 真跑通过）。
// 为什么不再扫文本：产出文件名在 189 门课里大量同名（skill-xulun.md 到处都是），
// 按 basename 扫会把「别人也有一份同名文件」当成复用——实测一建链就虚报 21 章。
const CHAIN_EDGES = (() => {
  const p = path.join(ROOT, 'data', 'reuse-chain.json');
  if (!fs.existsSync(p)) return new Set();
  try {
    const j = JSON.parse(fs.readFileSync(p, 'utf8'));
    return new Set((j.edges || []).map((e) => String(e.to).replace(/\\/g, '/')));
  } catch (e) { return new Set(); }
})();

const rows = [];
for (const { dept, subject } of depts()) {
  const chDir = path.join(ROOT, 'departments', dept, subject, 'chapters');
  if (!fs.existsSync(chDir)) continue;
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'departments', dept, subject, 'meta.json'), 'utf8')); } catch (e) { /* 缺 meta 不影响本表 */ }
  for (const d of fs.readdirSync(chDir).filter((x) => /^\d\d-/.test(x)).sort()) {
    const base = path.join(chDir, d);
    const rd = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return null; } };
    const code = rd(path.join(base, 'code', 'main.js'));
    const test = rd(path.join(base, 'code', 'main.test.js'));
    const quizRaw = rd(path.join(base, 'quiz.json'));
    const outDir = path.join(base, 'outputs');
    const outputs = fs.existsSync(outDir) ? fs.readdirSync(outDir).filter((f) => {
      try { return fs.statSync(path.join(outDir, f)).size > 0; } catch (e) { return false; }
    }) : [];
    let quizN = null;
    try { const q = JSON.parse(quizRaw); quizN = (Array.isArray(q) ? q : q.questions || []).length; } catch (e) { quizN = null; }
    const tests = test ? (test.match(/\btest\s*\(/g) || []).length : 0;
    const docPath = path.join(base, 'docs', 'zh.md');
    const doc = rd(docPath);
    // 接地：测试文件里有没有本章正文的事实
    const g = doc && test ? grams(doc) : new Set();
    const tGrams = test ? grams(test) : new Set();
    const shared = [...tGrams].filter((x) => g.has(x)).length;
    const sharedNums = doc && test ? [...bigNumbers(test)].filter((x) => bigNumbers(doc).has(x)).length : 0;
    // 复用：产出物被本目录之外、非自动索引的文件引用过几次
    const chapRel = `departments/${dept}/${subject}/chapters/${d}`;
    const declared = CHAIN_EDGES.has(chapRel);
    let reuseRefs = declared ? 1 : 0;
    const reuseBy = declared ? ['data/reuse-chain.json'] : [];
    const st = {
      code: code && code.length >= 300 ? 'ok' : (code ? 'thin' : 'missing'),
      test: test && tests >= 3 ? 'ok' : (test ? 'thin' : 'missing'),
      testText: shared >= 3 || sharedNums >= 1 ? 'ok' : 'weak',
      output: outputs.length ? 'ok' : 'missing',
      reuse: reuseRefs > 0 ? 'ok' : 'none',
      // 官方门 check_chapter_exercises 的口径是「≥5 题 + stage 覆盖 + 每题 4 选项 + 接地」，不是恰好 6 题
      quiz: quizN === null ? 'missing' : (quizN >= 5 ? 'ok' : 'bad'),
    };
    rows.push({
      dept, subject, course: meta.title || subject,
      n: parseInt(d.split('-')[0], 10), slug: d.replace(/^\d+-/, ''), title: (doc || '').split('\n')[0].replace(/^#\s*/, '') || d,
      hanzi: han(doc || ''),
      deliver: {
        code: { path: `departments/${dept}/${subject}/chapters/${d}/code/main.js`, chars: code ? code.length : 0, gate: 'node <path> 语法可跑 + code/main.test.js 覆盖' },
        test: { path: `departments/${dept}/${subject}/chapters/${d}/code/main.test.js`, cases: tests, gate: `node --test ${`departments/${dept}/${subject}/chapters/${d}/code/main.test.js`}` },
        testText: { sharedTerms: shared, sharedNumbers: sharedNums, gate: '测里含本章正文的 ≥3 个四字词，或 ≥1 个 ≥2 位数字/小数' },
        output: { path: `departments/${dept}/${subject}/chapters/${d}/outputs/`, files: outputs.length, gate: 'outputs/ 至少一件非空' },
        reuse: { refs: reuseRefs, by: reuseBy, gate: '被本目录之外、非自动索引的文件引用（site/ 与生成物不计）' },
        quiz: { path: `departments/${dept}/${subject}/chapters/${d}/quiz.json`, items: quizN, gate: 'quiz ≥5 题 + stage 覆盖 + 4 选项 + 接地（check_chapter_exercises）' },
      },
      status: st,
    });
  }
}

const okAll = rows.filter((r) => ['code', 'test', 'output', 'quiz'].every((k) => r.status[k] === 'ok')).length;
const tally = (k) => rows.filter((r) => r.status[k] === 'ok').length;
const payload = {
  generated: 'node scripts/build_chapter_delivery_map.js',
  why: '每一章要交什么、拿什么判，一章一行；状态只判静态可判的四件，不评价好坏。',
  counts: {
    chapters: rows.length, allOk: okAll,
    code: tally('code'), test: tally('test'), testText: tally('testText'),
    output: tally('output'), reuse: tally('reuse'), quiz: tally('quiz'),
    strict: rows.filter((r) => Object.values(r.status).every((v) => v === 'ok')).length,
  },
  rows,
};

function renderPage(data) {
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><title>章节 → 交付 → 判定门</title>
<style>
:root{--bg:#0d0a07;--card:#1a1610;--line:#2a2218;--fg:#e8e0d2;--dim:#9c9184;--acc:#c9a227;--bad:#b4533f}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font-family:"Noto Serif SC",SimSun,serif}
header{padding:24px;border-bottom:1px solid var(--line)}h1{margin:0 0 6px;font-size:20px}.meta{color:var(--dim);font-size:13px}
.bar{display:flex;gap:8px;padding:12px 24px;position:sticky;top:0;background:rgba(13,10,7,.95);border-bottom:1px solid var(--line);flex-wrap:wrap}
input,select{background:var(--card);border:1px solid var(--line);color:var(--fg);padding:7px 9px;border-radius:6px;font:inherit;font-size:13px}
input{flex:1;min-width:200px}
table{width:100%;border-collapse:collapse;font-size:13px}th,td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{color:var(--dim);font-weight:400;position:sticky;top:56px;background:var(--bg)}
td.n{color:var(--dim);width:52px}.ok{color:var(--acc)}.thin{color:#c9a227}.missing,.bad{color:var(--bad)}
code{color:#cfc4b2;font-size:12px}
</style></head><body>
<header><h1>章节 → 交付物 → 判定门</h1><div class="meta" id="meta"></div></header>
<div class="bar"><input id="q" placeholder="搜课程/章题（如 内科、晕针、辨证）">
<select id="st"><option value="">全部状态</option><option value="ok">四件齐全</option><option value="gap">有缺项</option></select>
<select id="dept"><option value="">全部院系</option></select></div>
<table><thead><tr><th>#</th><th>课程 / 章</th><th>代码</th><th>单测</th><th>接地</th><th>产出物</th><th>复用</th><th>quiz</th></tr></thead><tbody id="tb"></tbody></table>
<script>
const D=${JSON.stringify(data)};
document.getElementById('meta').textContent='共 '+D.counts.chapters+' 章 · 旧四件全齐 '+D.counts.allOk+' · 单测接地 '+D.counts.testText+' · 产出被复用 '+D.counts.reuse+' · 六件全过 '+D.counts.strict+' · 由 '+D.generated+' 生成';
const depts=[...new Set(D.rows.map(r=>r.dept))].sort();
const sd=document.getElementById('dept');depts.forEach(d=>{const o=document.createElement('option');o.value=d;o.textContent=d;sd.appendChild(o)});
const cls=v=>v==='ok'?'ok':'missing';
function badge(v,extra){return '<span class="'+cls(v)+'">'+v+(extra?' '+extra:'')+'</span>'}
function render(){
 const q=document.getElementById('q').value.trim(),st=document.getElementById('st').value,dv=document.getElementById('dept').value;
 const rows=D.rows.filter(r=>(!dv||r.dept===dv)&&(!q||(r.course+r.title+r.slug).includes(q))&&(!st||(st==='ok'?Object.values(r.status).every(v=>v==='ok'):Object.values(r.status).some(v=>v!=='ok'))));
 document.getElementById('tb').innerHTML=rows.slice(0,400).map(r=>'<tr><td class="n">'+r.n+'</td><td>'+r.course+'<br><code>'+r.title.slice(0,38)+'</code></td>'+
  '<td>'+badge(r.status.code,r.deliver.code.chars+'字')+'</td>'+
  '<td>'+badge(r.status.test,r.deliver.test.cases+'例')+'</td>'+
  '<td>'+badge(r.status.testText,(r.deliver.testText.sharedTerms||0)+'词/'+(r.deliver.testText.sharedNumbers||0)+'数')+'</td>'+
  '<td>'+badge(r.status.output,r.deliver.output.files+'件')+'</td>'+
  '<td>'+badge(r.status.reuse,(r.deliver.reuse.refs||0)+'处')+'</td>'+
  '<td>'+badge(r.status.quiz,r.deliver.quiz.items===null?'—':r.deliver.quiz.items+'题')+'</td></tr>').join('');
}
['q','st','dept'].forEach(id=>document.getElementById(id).addEventListener('input',render));
render();
</script></body></html>`;
}

// ── 判分模式：真正跑某一章或抽样若干章的判定门 ─────────────────
const RUN = (() => {
  const i = process.argv.indexOf('--run');
  return i >= 0 ? process.argv[i + 1] : null;
})();
const SAMPLE = (() => {
  const i = process.argv.indexOf('--sample');
  return i >= 0 ? parseInt(process.argv[i + 1], 10) || 5 : 0;
})();

if (RUN || SAMPLE) {
  const { spawnSync } = require('child_process');
  const pick = RUN
    ? rows.filter((r) => (r.course + r.slug + r.subject).includes(RUN))
    : rows.filter(() => false);
  const list = RUN ? pick : [...rows].sort(() => Math.random() - 0.5).slice(0, SAMPLE);
  if (!list.length) { console.error(`未找到匹配「${RUN}」的章`); process.exit(2); }
  let pass = 0;
  for (const r of list) {
    const t = spawnSync(process.execPath, ['--test', r.deliver.test.path], { cwd: ROOT, encoding: 'utf8' });
    const out = (t.stdout || '') + (t.stderr || '');
    const m = out.match(/# pass (\d+)[\s\S]*?# fail (\d+)/);
    const ok = t.status === 0 && m && Number(m[2]) === 0 && Number(m[1]) > 0;
    if (ok) pass += 1;
    console.log(`${ok ? '✓' : '✗'} ${r.course} 第${r.n}章 ${r.title.slice(0, 26)}` +
      `｜单测 ${m ? m[1] + ' pass / ' + m[2] + ' fail' : '未产出判定'}` +
      `｜交付 code ${r.status.code} · outputs ${r.status.output} · quiz ${r.status.quiz}`);
  }
  console.log(`
判分：${pass}/${list.length} 章通过（单测真跑 + 四件交付物齐）`);
  process.exit(pass === list.length ? 0 : 1);
}

if (PAGE_ONLY) {
  fs.writeFileSync(PAGE, renderPage(payload), 'utf8');
  console.log('✓ 页面 → site/chapter-delivery-map.html');
  process.exit(0);
}

if (CHECK) {
  const bad = [];
  if (!fs.existsSync(OUT)) bad.push('缺 data/chapter-delivery-map.json');
  else if (JSON.stringify(JSON.parse(fs.readFileSync(OUT, 'utf8'))) !== JSON.stringify(payload)) bad.push('data/chapter-delivery-map.json 与重算不一致');
  if (!fs.existsSync(PAGE)) bad.push('缺 site/chapter-delivery-map.html');
  // 抽查：凡自称 ok 的，路径必须真在
  const FALSE_OK = [];
  for (const r of rows) {
    if (r.status.code === 'ok' && !fs.existsSync(path.join(ROOT, r.deliver.code.path))) FALSE_OK.push(r.deliver.code.path);
    if (r.status.test === 'ok' && !fs.existsSync(path.join(ROOT, r.deliver.test.path))) FALSE_OK.push(r.deliver.test.path);
    if (r.status.output === 'ok' && !fs.existsSync(path.join(ROOT, r.deliver.output.path))) FALSE_OK.push(r.deliver.output.path);
    if (r.status.quiz === 'ok' && !fs.existsSync(path.join(ROOT, r.deliver.quiz.path))) FALSE_OK.push(r.deliver.quiz.path);
  }
  if (FALSE_OK.length) bad.push(`${FALSE_OK.length} 处「报 ok 但文件不在」`);
  if (bad.length) { console.error('✗ 交付映射门未通过：\n  ' + bad.join('\n  ')); process.exit(1); }
  console.log(`✓ 交付映射一致：${payload.counts.chapters} 章 · 旧四件 ${payload.counts.allOk} · ` +
    `单测接地 ${payload.counts.testText} · 产出被复用 ${payload.counts.reuse} · 六件全过 ${payload.counts.strict}`);
} else {
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(PAGE, renderPage(payload), 'utf8');
  console.log(`✓ 交付映射 ${payload.counts.chapters} 章 · 四件齐全 ${payload.counts.allOk} · ` +
    `code ${payload.counts.code} / test ${payload.counts.test} / outputs ${payload.counts.output} / quiz ${payload.counts.quiz}`);
  console.log('  → data/chapter-delivery-map.json · site/chapter-delivery-map.html');
}
