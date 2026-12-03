#!/usr/bin/env node
/**
 * sandbox_train.js —— 虚拟病人沙盒（终端版）
 *
 * 病人只会说数据里有的那几句（逐字取自《中医证候学》），问不到就回「说不清」——
 * 这不是偷懒，是纪律：编出来的症状会把练习变成背台词。
 *
 * 用法：
 *   node scripts/sandbox_train.js            随机一例，交互问诊
 *   node scripts/sandbox_train.js --case 3   指定第 3 例
 *   node scripts/sandbox_train.js --selftest 无人值守跑一遍（CI 用，退出码判定）
 *
 * 交互命令：
 *   直接输入词（如「寒热」「汗」「舌」「脉」「二便」「胸胁」）→ 病人按词回答
 *   list      列出可问的方向（由本例症状项的词面提示，不给答案）
 *   判 X证    提交判断
 *   弃权      看答案并记不合格
 *   退出
 */
'use strict';

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const ROOT = path.resolve(__dirname, '..');
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'sandbox-cases.json'), 'utf8'));
const ALIAS = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'standards','zhenghou-cidian','口语别名.json'), 'utf8')); } catch (e) { return { 别名: {}, 危象: {} }; }
})();

const argv = process.argv.slice(2);
const SELFTEST = argv.includes('--selftest');
const idx = argv.indexOf('--case');
const CASE = idx >= 0 ? Math.max(0, Math.min(DATA.cases.length - 1, parseInt(argv[idx + 1], 10) - 1)) : Math.floor(Math.random() * DATA.cases.length);

// 病人说话：术语 → 口语（词表里有就换，没有就照原文说）
function toPatient(s) {
  const raw = String(s);
  const pairs = Object.entries(ALIAS.别名 || {})
    .filter(([, term]) => term && term.length >= 2)   // 单字术语（便/汗/热）替换会造出「大大便」这类错，不用
    .sort((a, b) => b[1].length - a[1].length);
  for (const [spoken, term] of pairs) if (raw === term) return spoken;   // 只换整条，不做句中替换
  return raw;
}

function makeCase(c) {
  const pool = [...c.symptoms, ...c.tonguePulse];
  const asked = new Set();
  return {
    c,
    pool,
    ask(word) {
      const w = String(word || '').trim();
      if (!w) return '（你没问）';
      const hits = pool.filter((x) => x.includes(w));
      const tp = c.tonguePulse.filter((x) => x.includes(w));
      if (!hits.length) {
        if (/舌/.test(w)) return '（病人伸了伸舌头，什么也没说——本例没记舌象）';
        if (/脉|按/.test(w)) return '（病人把手臂伸过来，你没有记录——本例没记脉象）';
        return '病人说：「这个……说不清。」';
      }
      hits.forEach((h) => asked.add(h));
      return '病人说：「' + hits.map(toPatient).join('；') + '。」';
    },
    triage() {
      const urgent = [];
      for (const [k, v] of Object.entries(ALIAS.危象 || {})) if (pool.some((x) => x.includes(k))) urgent.push(k + '→' + v);
      return urgent;
    },
    judge(name) {
      const got = String(name || '').replace(/\s/g, '');
      // 底本标题会把兄弟证名粘在一起，判分允许「尾名包含」：答「肺阴虚证」而标签是「肺阴虚肺气虚证」算对
      const ok = got === c.name || (got.length >= 4 && c.name.includes(got)) || (c.accept || []).includes(got);
      const cover = pool.length ? asked.size / pool.length : 0;
      const urgent = this.triage();
      return {
        correct: ok, expect: c.name, cover: Math.round(cover * 100),
        urgent,
        verdict: ok ? (cover >= 0.5 ? '过：判对且问够一半证据' : '过但证据不足：判对，问到的证据不到一半') : '不过：判错证型',
      };
    },
  };
}

function prompt(c) {
  const chief = toPatient(c.symptoms[0] || '（无主诉）');
  return [
    '────────────────────────────────────────────',
    `病人来了。主诉：「${chief}」`,
    `（本病例共 ${c.symptoms.length + c.tonguePulse.length} 条可问证据；问不到就是问不到）`,
    '问法：直接输入关键词（如 寒热 / 汗 / 舌 / 脉 / 大便 / 胸胁），或 list、判 X证、弃权、退出',
    '────────────────────────────────────────────',
  ].join('\n');
}

if (SELFTEST) {
  // 无人值守：取第一例，问它的两条证据 + 一条无关词，然后判对，再判错一次
  const c = DATA.cases[0];
  const s = makeCase(c);
  const a1 = s.ask(c.symptoms[0].slice(0, 2));
  const a2 = s.ask(c.tonguePulse.length ? '舌' : '脉');
  const a3 = s.ask('量子纠缠');
  const right = s.judge(c.name);
  const wrong = s.judge('不是这个证');
  const checks = [
    ['病例可读', !!c.name && c.symptoms.length > 0],
    ['回答取自原文', a1.includes('病人说')],
    ['问不到会回「说不清」或记录缺失', /说不清|没记/.test(a3)],
    ['判对判定正确', right.correct === true],
    ['判错判定正确', wrong.correct === false],
    ['有覆盖率', typeof right.cover === 'number'],
    ['危象可查', Array.isArray(right.urgent)],
  ];
  let fail = 0;
  for (const [k, ok] of checks) { if (!ok) fail += 1; console.log((ok ? '✓ ' : '✗ ') + k); }
  console.log(`\n沙盒自检：${checks.length - fail}/${checks.length} 通过 · 病例库 ${DATA.cases.length} 例 · 证据 ${DATA.counts.symptoms + DATA.counts.tonguePulse} 条`);
  process.exit(fail ? 1 : 0);
}

const c = DATA.cases[CASE];
const s = makeCase(c);
console.log(prompt(c));
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let score = { 过: 0, 不过: 0 };

rl.on('line', (line) => {
  const t = line.trim();
  if (!t) return;
  if (t === '退出' || t === 'q') { console.log(`本轮：过 ${score.过} · 不过 ${score.不过}`); rl.close(); return; }
  if (t === 'list') {
    console.log('可问方向（由本例词面提示，不给答案）：' + c.symptoms.slice(0, 6).map((x) => x.slice(0, 2)).join(' / ') + ' / 舌 / 脉');
    return;
  }
  if (t === '弃权') {
    console.log(`答案是「${c.name}」。病机：${c.mechanism || '（原文未单列）'}；出处 ${c.source.file} · ${c.source.unit.slice(0, 24)}`);
    score.不过 += 1; rl.close(); return;
  }
  if (t.startsWith('判')) {
    const r = s.judge(t.replace(/^判\s*/, ''));
    console.log(`${r.correct ? '✓' : '✗'} ${r.verdict}｜应为「${r.expect}」｜证据覆盖 ${r.cover}%`);
    if (r.urgent.length) console.log('⚠ 本例含危象词：' + r.urgent.join('、') + '（先分流，再辨证）');
    if (!r.correct) console.log(`病机：${c.mechanism || '（原文未单列）'}；出处 ${c.source.file} · ${c.source.unit.slice(0, 24)}`);
    score[r.correct ? '过' : '不过'] += 1;
    rl.close(); return;
  }
  console.log(s.ask(t));
});
