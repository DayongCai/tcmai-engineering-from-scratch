#!/usr/bin/env node
/**
 * scripts/repin_chapter_tests.js —— 正文改动后，重钉章节测试里的「体量数字」
 *
 * 为什么需要它：章节目的 `code/main.test.js` 里钉着「正文 N 汉字 / M 段 / K 节」这类实测值，
 * 这是**故意的**——正文一改就该报红。但正文的改动往往是全局的：
 *   例：`9942a32d6 去名 + 资料来源（主要参考）` 给每章加了一节「## 资料来源（主要参考）」，
 *   2169 章全部 +1 节、+98 汉字 —— 从那天起 `chapters` 门（tests/test_chapter_code.js）就是红的，
 *   因为没有任何人把钉值跟着重算。实测：13015 个子测试里 1080 条失败，全部是这类体量钉值。
 *
 * 口径（重要，改代码前先读）：
 *   - 只重钉**体量/结构**类数字：汉字数、段数、节数、平均段长、实质段数与字数、表格行/列数。
 *     这些是「正文有多大」的直接后果，正文改了它们就该跟着改。
 *   - **绝不**改内容判据：引文接地条数（grounded）、算术量、quiz 题数/选项数/答案分布、
 *     提示词命中数 —— 那些变了要么是真回归，要么需要人判断；自动抹平等于把红线删掉。
 *   - 值一律**现算**：模块级表达式在子进程里用该章 main.js 求值；测试体内的断言从
 *     `node --test` 自己的 "actual !== expected" 取实算值。两种来源都与正文/代码同源，
 *     并且 `hanzi(readDoc())` 与 `r.docHanzi` 必须互相对得上（两条独立路径）。
 *
 * 用法：
 *   node scripts/repin_chapter_tests.js --check     # 只报告漂移（CI 用；有漂移退出 1）
 *   node scripts/repin_chapter_tests.js --fix       # 重钉并写盘（改完正文后人工跑）
 *   --limit=N 只处理前 N 章（调试用）
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { ROOT, loadCurriculum, subjectStatus } = require('./lib');

const FIX = process.argv.includes('--fix');
const LIMIT = Number((process.argv.find((a) => a.startsWith('--limit')) || '').split('=')[1] || 0);
/** --only=<相对路径或后缀>：只处理一章（单章验证/排查用） */
const ONLY = (process.argv.find((a) => a.startsWith('--only')) || '').split('=')[1] || '';
const CONC = Number(process.env.CONC || 6);

/** 只重钉这些表达式（模块级）—— 体量/结构，不含内容判据 */
const SIZE_EXPR = /^(r\.(docHanzi|paragraphs|paras|sections\.length|avgPara|hanzi|segs|segHanzi)|hanzi\(.*\)|countHanzi\(.*\)|sections\(.*\)\.length|sections\.length|h2Titles\(.*\)\.length|titles\.length|report\(\)\.size\.hanzi|summarize\(\)\.hanzi|A\.(hanzi|sections\.length)|a\.(body|perSection)|m\.hanzi|s\.(hanzi|secs)|o\.paragraphs)$/;
const ASSERT_RE = /(assert\.(?:strictEqual|equal)\(\s*)([^,]+?)(\s*,\s*)(-?\d+)(\s*[,)])/g;
const NUM_ASSERT_LINE = /assert\.(?:strictEqual|equal)\([^,]+,\s*(-?\d+(?:\.\d+)?)\s*(?:[,)])/;
/** 体量断言的标题特征：命中这些词的子测试才允许按输出重钉 */
const SIZE_TITLE = /正文规模|规模|小节结构|段落结构|分节|节数|段数|汉字|骨架|实测|快照/;
/** 内容判据的表达式中，出现即跳过 */
const CONTENT_EXPR = /grounded|verdict|weight|threshold|collectItem|hardRules|cells|answers|options|quiz|题数|选项|命中|hit/i;

/**
 * stdout 里的**体量**断言：这类断言把数字写死在正则或字符串里，`parseFails` 抓不到
 * （TAP 只给 operator:'match'，没有 actual/expected 数字对），所以历史上一律落到「需人工」。
 *
 * 只收**无歧义的单位**，且都拿 main.js 的实际输出现算：
 *   `正文 3,061 汉字` / `实质段 28 段（≥35 汉字…）` / `段落 36 个`
 * 刻意不收：比率与占比（`28.8%`）、接地条数、单元数、表行列数 —— 那是内容判据，变了要人看。
 *
 * mode='tail' 表示「数字 + 单位」两段（只换首个匹配），mode='pair' 表示「前导词 + 数字 + 单位」三段。
 * `(?<![≥\d])` 是为了不把 `≥35 汉字` 这个**阈值**（也不是数字串的尾巴）当成体量数字替换掉。
 */
const STDOUT_SIZE = [
  { name: '汉字', mode: 'tail', re: /(?<![≥\d])(\d[\d,]*)(\s*汉字)/g, pick: (m) => m.hanzi },
  { name: '汉字(前置)', mode: 'pair', re: /(汉字\s*)(\d[\d,]*)(\s*字)/g, pick: (m) => m.hanzi },
  // `规模：汉字 3790 · 段 33（正文段 23）· 二级节 6` —— 数字后不是「字」而是分隔点
  { name: '汉字(粗)', mode: 'pair', re: /(汉字\s*)(\d[\d,]*)(\s*·)/g, pick: (m) => m.hanzi },
  // `out.includes('汉字 ' + 2809 + ' 字')` —— 数字嵌在字符串拼接里（运动医学等 22 章）
  { name: '汉字(拼接)', mode: 'pair', re: /(汉字\s*'\s*\+\s*)(\d[\d,]*)(\s*\+\s*'\s*字)/g, pick: (m) => m.hanzi },
  { name: '实质段', mode: 'pair', re: /(实质段\s*)(\d+)(\s*段)/g, pick: (m) => m.subst },
  { name: '段落', mode: 'pair', re: /(段落\s*)(\d+)(\s*个)/g, pick: (m) => m.paras },
  // `汉字 2991 字 · 节 7 节 · 表格 4 张` —— 骨病学的输出格式，钉的是「节 N 节」
  { name: '节数', mode: 'pair', re: /(节\s*)(\d+)(\s*节)/g, pick: (m) => m.sections },
];

/** 保号：原数字带千分位就继续带，不带就不带 */
function keepNumFormat(numStr, want) {
  return numStr.includes(',') ? Number(want).toLocaleString('en-US') : String(want);
}

/**
 * 在**一行**里按规则替换体量数字。
 * 注意不能靠回调参数个数判断形态：replace 回调总会多传 offset 与整串，
 * 三元组规则的第 3 个参数会是 offset 而不是后随组（这个坑踩过一次，见 CHANGELOG）。
 */
function applySizeRule(line, rule, want) {
  if (rule.mode === 'tail') {
    let done = false;
    return line.replace(rule.re, (full, num) => {
      if (done) return full;
      done = true;
      if (num.replace(/,/g, '') === String(want)) return full;
      return full.replace(num, keepNumFormat(num, want));
    });
  }
  return line.replace(rule.re, (full, pre, num, post) => {
    if (num === String(want)) return full;
    return `${pre}${keepNumFormat(num, want)}${post}`;
  });
}

/** 从 main.js 的实际 stdout 取体量实测值（first-match；正文规模行总是在最前） */
function measureStdout(out) {
  const text = String(out || '');
  const grab = (re) => {
    const m = text.match(re);
    return m ? m[1].replace(/,/g, '') : null;
  };
  return {
    hanzi: grab(/(?<![≥\d])(\d[\d,]*)\s*汉字/) || grab(/汉字\s*(\d[\d,]*)\s*字/) || grab(/汉字\s*(\d[\d,]*)\s*·/),
    subst: grab(/实质段\s*(\d+)\s*段/),
    paras: grab(/段落\s*(\d+)\s*个/),
    sections: grab(/节\s*(\d+)\s*节/),
  };
}

function chapters() {
  const out = [];
  for (const s of loadCurriculum().departments.flatMap((d) => d.subjects)) {
    if (subjectStatus(s).built === 0) continue;
    const dir = path.join(ROOT, s.path, 'chapters');
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const cdir = path.join(dir, name);
      if (!fs.statSync(cdir).isDirectory()) continue;
      const tf = path.join(cdir, 'code', 'main.test.js');
      if (!fs.existsSync(tf)) continue;
      out.push({ rel: `${s.path}/chapters/${name}`, dir: cdir, tf });
    }
  }
  return out;
}

/* ── ① 模块级表达式：在子进程里用该章 main.js 求值 ───────────────── */
function evalCtx(c, exprs) {
  const script = `
    const fs = require('node:fs'), path = require('node:path');
    const dir = ${JSON.stringify(c.dir)};
    const m = require(path.join(dir, 'code', 'main.js'));
    const doc = fs.readFileSync(path.join(dir, 'docs', 'zh.md'), 'utf8');
    let quiz = null; try { quiz = JSON.parse(fs.readFileSync(path.join(dir, 'quiz.json'), 'utf8')); } catch {}
    const hanzi = (s) => (String(s || '').match(/[\\u3400-\\u4dbf\\u4e00-\\u9fff]/g) || []).length;
    const base = {};
    for (const [k, v] of Object.entries(m)) if (['function','number','string'].includes(typeof v)) base[k] = v;
    const r = typeof m.analyze === 'function' ? m.analyze() : null;
    const a = r && r.arith ? r.arith : null;
    const ctx = { ...base, r, a, m, doc, quiz, hanzi, readDoc: m.readDoc || (() => doc), readQuiz: () => quiz };
    const out = {};
    for (const e of JSON.parse(process.env.EXPRS || '[]')) {
      try { const v = new Function(...Object.keys(ctx), 'return (' + e + ')') (...Object.values(ctx));
        if (typeof v === 'number' && Number.isFinite(v)) out[e] = v; } catch {}
    }
    console.log(JSON.stringify(out));
  `;
  const r = spawnSync(process.execPath, ['-e', script], { cwd: c.dir, encoding: 'utf8', env: { ...process.env, EXPRS: JSON.stringify(exprs) } });
  if (r.status !== 0) return {};
  try { return JSON.parse(r.stdout.trim().split('\n').pop()); } catch { return {}; }
}

/** 独立口径：正文文件里的汉字数（与 main.js 无关），用于交叉核对 */
function docHanzi(c) {
  const text = fs.readFileSync(path.join(c.dir, 'docs', 'zh.md'), 'utf8');
  return (text.match(/[\u3400-\u4dbf\u4e00-\u9fff]/g) || []).length;
}

/* ── ② 测试体内的断言：从 node --test 的输出取实算值 ─────────────── */
function runTest(c) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, ['--test', 'code/main.test.js'], { cwd: c.dir });
    let out = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (out += d));
    p.on('close', (code) => resolve({ code, out }));
  });
}

function parseFails(out) {
  const fails = [];
  let cur = null;
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^not ok \d+ - (.+)$/);
    if (m) { cur = { name: m[1], pairs: [], line: null }; fails.push(cur); continue; }
    if (!cur) continue;
    if (/^\s*(ok|not ok) \d+ - /.test(line)) { cur = null; continue; }
    const p = line.match(/^\s*(-?\d+(?:\.\d+)?) !== (-?\d+(?:\.\d+)?)$/);
    if (p) cur.pairs.push({ actual: Number(p[1]), expected: Number(p[2]) });
    // 断言失败落在哪一行：只认 stack 里的 `TestContext.<anonymous> (…main.test.js:NNN:C)`，
    // 不能认 `location:`（那是 test 起始行，不是断言行）
    const stk = line.match(/TestContext\.<anonymous> \([^)]*main\.test\.js:(\d+):\d+\)/);
    if (stk) cur.line = Number(stk[1]);
  }
  return fails.filter((f) => f.pairs.length && SIZE_TITLE.test(f.name) && !CONTENT_EXPR.test(f.name));
}

function blocks(lines) {
  const out = [];
  let start = -1, title = null;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^test\('([^']*)'/);
    if (m) {
      if (start >= 0) out.push({ title, start, end: i - 1 });
      start = i; title = m[1];
    }
  }
  if (start >= 0) out.push({ title, start, end: lines.length - 1 });
  return out;
}

function planOutputEdits(c, fails, lines) {
  const bs = blocks(lines);
  const edits = [];
  for (const f of fails) {
    const b = bs.find((x) => f.name.startsWith(x.title) || x.title.startsWith(f.name));
    if (!b) continue;
    for (const p of f.pairs) {
      const cands = [];
      for (let i = b.start; i <= b.end; i++) {
        const mm = lines[i].match(NUM_ASSERT_LINE);
        if (mm && Number(mm[1]) === p.expected) cands.push(i);
      }
      if (cands.length === 1) edits.push({ line: cands[0], from: p.expected, to: p.actual });
    }
  }
  return edits;
}

/**
 * 失败子测试的名字。
 *
 * 这里**不按 test 名过滤**：实测「命令行可运行：打印章题、命中与边界声明」这种名字里
 * 一个体量词都没有，里面却钉着「实质段 26 段」；按名字筛会整类漏掉。
 * 真正的守门在 planStdoutEdits：只改「行内命中 STDOUT_SIZE 单位 + 现算值与钉值不同」的那几行。
 */
function parseFailNames(out) {
  const names = [];
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^not ok \d+ - (.+)$/);
    if (!m) continue;
    const name = m[1].replace(/^\[[^\]]*\]\s*/, '').trim();
    if (!names.includes(name)) names.push(name);
  }
  return names;
}

/** 跑一次 main.js 拿实际 stdout（只在测试已经失败时才跑） */
function runMainOut(c) {
  const r = spawnSync(process.execPath, ['code/main.js'], { cwd: c.dir, encoding: 'utf8', timeout: 60000 });
  return r.status === 0 ? String(r.stdout || '') : '';
}

/**
 * 把失败子测试块里 stdout 体量断言上的数字换成现算值。
 * 只动 `数字 + 单位` 这一小段，别的字符一个不碰；单位不在 STDOUT_SIZE 里的一律不改。
 */
function planStdoutEdits(names, lines, measure) {
  const bs = blocks(lines);
  const edits = [];
  for (const name of names) {
    const b = bs.find((x) => name.startsWith(x.title) || x.title.startsWith(name));
    if (!b) continue;
    for (let i = b.start; i <= b.end; i++) {
      const line = lines[i];
      if (!/assert\.(match|ok|includes)/.test(line)) continue;
      let next = line;
      for (const rule of STDOUT_SIZE) {
        const want = rule.pick(measure);
        if (want == null) continue;
        next = applySizeRule(next, rule, want);
      }
      if (next !== line) edits.push({ line: i, text: next });
    }
  }
  return edits;
}

/**
 * ③ 期望值集中在模块级常量里时（`const EXPECT = { hanzi: 2784, … }`），
 *    断言写的是 `assert.strictEqual(A.hanzi, EXPECT.hanzi)` —— 两边都是变量，
 *    ASSERT_RE 与 NUM_ASSERT_LINE 都抓不到，repin 以前只能打印「需人工」。
 *    这里用「TAP 给的 expected 数字 → 在模块级常量区唯一定位」重钉。
 *
 * 两个硬约束（宁可漏，不可误改）：该数字在**整个文件**里只能出现一次；
 * 且命中的行必须在第一个 `test(` 之前、不是注释行。
 */
function planConstEdits(fails, lines) {
  const text = lines.join('\n');
  const firstTest = lines.findIndex((l) => /^test\(/.test(l));
  const top = firstTest < 0 ? lines.length : firstTest;
  const edits = [];

  /** 模块级常量区里 `key: 123` 的整行位置（唯一才算） */
  const byKey = (key, expected) => {
    const hits = [];
    for (let i = 0; i < top; i++) {
      const l = lines[i];
      if (/^\s*(\/\/|\*|\/\*)/.test(l)) continue;
      if (new RegExp(`^\\s*["']?${key}["']?\\s*:\\s*${expected}\\s*[,;]?\\s*$`).test(l)) hits.push(i);
    }
    return hits.length === 1 ? hits[0] : -1;
  };

  /** 整文件里唯一出现的数字（兜底路径） */
  const byValue = (expected) => {
    const occ = (text.match(new RegExp(`(?<![\\d,.])${expected}(?![\\d]|,\\d{3})`, 'g')) || []).length;
    if (occ !== 1) return -1;
    const hits = [];
    for (let i = 0; i < top; i++) {
      if (/^\s*(\/\/|\*|\/\*)/.test(lines[i])) continue;
      if (new RegExp(`(:|=)\\s*${expected}(\\s*[,;]|\\s*$)`).test(lines[i])) hits.push(i);
    }
    return hits.length === 1 ? hits[0] : -1;
  };

  for (const f of fails) {
    for (const p of f.pairs) {
      if (p.actual === p.expected) continue;
      // A. 先按断言行右侧的 `EXPECT.<key>` 精确找常量（值不唯一时也稳）
      let i = -1;
      if (f.line) {
        const srcLine = lines[f.line - 1] || '';
        const km = srcLine.match(/assert\.(?:strictEqual|equal)\([^,]+,\s*[A-Za-z_$][\w$]*\.(\w+)/);
        if (km) i = byKey(km[1], p.expected);
      }
      // B. 退到「整文件唯一出现的数字」
      if (i < 0) i = byValue(p.expected);
      if (i < 0) continue;
      const next = lines[i].replace(new RegExp(`(:|=)(\\s*)${p.expected}(\\s*[,;]|\\s*$)`), `$1$2${p.actual}$3`);
      if (next !== lines[i]) edits.push({ line: i, text: next });
    }
  }
  return edits;
}

/* ── 主流程 ─────────────────────────────────────────────────────── */
(async () => {
  const list = chapters();
  const uses = ONLY ? list.filter((c) => c.rel === ONLY || c.rel.endsWith(ONLY)) : (LIMIT ? list.slice(0, LIMIT) : list);
  const drift = [];
  let checked = 0;

  for (const c of uses) {
    const src = fs.readFileSync(c.tf, 'utf8');
    let lines = src.split('\n');
    let changed = false;

    // ① 模块级体量表达式
    const exprs = [...new Set([...src.matchAll(ASSERT_RE)].map((m) => m[2].trim()))]
      .filter((e) => SIZE_EXPR.test(e) && !CONTENT_EXPR.test(e));
    if (exprs.length) {
      const vals = evalCtx(c, exprs);
      for (const m of src.matchAll(ASSERT_RE)) {
        const expr = m[2].trim();
        if (!(expr in vals)) continue;
        const oldV = Number(m[4]);
        const newV = vals[expr];
        if (newV === oldV) continue;
        // 交叉核对：汉字这条必须与正文文件独立计数一致
        if (/hanzi|docHanzi/i.test(expr)) {
          const real = docHanzi(c);
          if (newV !== real) { console.log(`  ⚠ ${c.rel} ${expr}: main.js 报 ${newV}，正文实数 ${real} —— 跳过（口径不一致）`); continue; }
        }
        lines = lines.map((l) => l.replace(
          new RegExp(`(assert\\.(?:strictEqual|equal)\\(\\s*${expr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*,\\s*)${oldV}(\\s*[,)])`),
          `$1${newV}$2`));
        changed = true;
      }
    }

    // ② 跑一次，把测试体内的体量断言按输出重钉（只在 --fix 时跑，--check 只跑 ① 与一次校验）
    let src2 = lines.join('\n');
    if (src2 !== src) { fs.writeFileSync(c.tf, src2, 'utf8'); changed = true; }

    let r = await runTest(c);
    checked++;
    // 一个 test 里常有 4–6 条 strictEqual（汉字 / 段数 / 节数 / 表格行列）。node:test 遇到第一条失败就抛，
    // TAP 只给出那一对 actual/expected —— 所以修完要**再跑一次**才知道下一条差多少。
    // 历史上 repin 只修一条就停，于是同一章每轮都「仍未通过」，看起来像修不动。这里最多转 5 圈。
    let rounds = 0;
    let fixed = 0;
    while (r.code !== 0 && rounds < 5) {
      rounds++;
      const body = src2.split('\n');
      // ②a：assert.strictEqual(expr, N) 形态的体量钉值
      const fails = parseFails(r.out);
      const edits = fails.length ? planOutputEdits(c, fails, body) : [];
      // ②b：体量数字写在 stdout 正则/字符串里的断言（上面那条路径抓不到，两条要同时跑）
      const names = parseFailNames(r.out);
      const measure = names.length ? measureStdout(runMainOut(c)) : null;
      const sedits = measure ? planStdoutEdits(names, body, measure) : [];
      // ③ 期望值在模块级常量里（两边都是变量）时，退到常量区重钉
      const cedit = fails.length ? planConstEdits(fails, body) : [];
      const n = edits.length + sedits.length + cedit.length;
      if (!n) {
        console.log(`  ⚠ ${c.rel}: 仍未通过，非体量数字断言 → 需人工`);
        break;
      }
      fixed += n;
      if (!FIX) break;                       // --check 只报告，不写盘也不转圈
      const ls = body;
      for (const e of edits) {
        ls[e.line] = ls[e.line].replace(
          new RegExp(`(assert\\.(?:strictEqual|equal)\\([^,]+,\\s*)${e.from}(\\s*[,)])`), `$1${e.to}$2`);
      }
      for (const e of sedits) ls[e.line] = e.text;
      for (const e of cedit) ls[e.line] = e.text;
      src2 = ls.join('\n');
      fs.writeFileSync(c.tf, src2, 'utf8');
      r = await runTest(c);                  // 改完再跑，修同一 test 里的下一条
    }
    if (fixed) drift.push({ rel: c.rel, count: fixed });
    if (checked % 300 === 0) console.log(`  … ${checked}/${uses.length}`);
  }

  const total = drift.reduce((n, d) => n + (d.count ?? d.edits.length), 0);
  console.log(`\n检查 ${uses.length} 章 · 体量钉值漂移 ${drift.length} 章 / ${total} 处`);
  if (drift.length && !FIX) { console.log('跑 `node scripts/repin_chapter_tests.js --fix` 重钉，然后复核 diff 再提交。'); process.exit(1); }
  if (!drift.length) console.log(FIX ? '✓ 已重钉' : '✓ 无漂移');
})();
