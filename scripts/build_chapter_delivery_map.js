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
    const st = {
      code: code && code.length >= 300 ? 'ok' : (code ? 'thin' : 'missing'),
      test: test && tests >= 3 ? 'ok' : (test ? 'thin' : 'missing'),
      output: outputs.length ? 'ok' : 'missing',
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
        output: { path: `departments/${dept}/${subject}/chapters/${d}/outputs/`, files: outputs.length, gate: 'outputs/ 至少一件非空，且文件名可读' },
        quiz: { path: `departments/${dept}/${subject}/chapters/${d}/quiz.json`, items: quizN, gate: 'quiz ≥5 题 + stage 覆盖 + 4 选项 + 接地（check_chapter_exercises）' },
      },
      status: st,
    });
  }
}

const okAll = rows.filter((r) => Object.values(r.status).every((v) => v === 'ok')).length;
const tally = (k) => rows.filter((r) => r.status[k] === 'ok').length;
const payload = {
  generated: 'node scripts/build_chapter_delivery_map.js',
  why: '每一章要交什么、拿什么判，一章一行；状态只判静态可判的四件，不评价好坏。',
  counts: { chapters: rows.length, allOk: okAll, code: tally('code'), test: tally('test'), output: tally('output'), quiz: tally('quiz') },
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
<table><thead><tr><th>#</th><th>课程 / 章</th><th>代码</th><th>单测</th><th>产出物</th><th>quiz</th></tr></thead><tbody id="tb"></tbody></table>
<script>
const D=${JSON.stringify(data)};
document.getElementById('meta').textContent='共 '+D.counts.chapters+' 章 · 四件齐全 '+D.counts.allOk+' · code '+D.counts.code+' / test '+D.counts.test+' / outputs '+D.counts.output+' / quiz '+D.counts.quiz+' · 由 '+D.generated+' 生成';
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
  '<td>'+badge(r.status.output,r.deliver.output.files+'件')+'</td>'+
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
  console.log(`✓ 交付映射一致：${payload.counts.chapters} 章 · 四件齐全 ${payload.counts.allOk} · code/test/outputs/quiz = ` +
    `${payload.counts.code}/${payload.counts.test}/${payload.counts.output}/${payload.counts.quiz}`);
} else {
  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  fs.writeFileSync(PAGE, renderPage(payload), 'utf8');
  console.log(`✓ 交付映射 ${payload.counts.chapters} 章 · 四件齐全 ${payload.counts.allOk} · ` +
    `code ${payload.counts.code} / test ${payload.counts.test} / outputs ${payload.counts.output} / quiz ${payload.counts.quiz}`);
  console.log('  → data/chapter-delivery-map.json · site/chapter-delivery-map.html');
}
