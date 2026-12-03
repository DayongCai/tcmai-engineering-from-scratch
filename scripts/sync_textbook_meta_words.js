#!/usr/bin/env node
/**
 * scripts/sync_textbook_meta_words.js —— 按磁盘实测回写某门课的 `meta.json → textbook.words / chaptersWritten`
 *
 * 为什么需要它：教材章一改（补判断层、加厚），meta 里这两个数就过期；`build_book.js --check`
 * 的收尾也提示「必须用实测字数填写」，但没有脚本负责写。
 *
 * 为什么不做 --all：实测 189 门里 163 门的 `textbook.words` 与教材汉字对不上，而且口径不止一种
 * （撰写层/外判层记汉字，导入层记源表字符或含标点的字符数，比值 1.0–4.0 都有）。
 * 全量重写会把不同来源的数字抹成一种口径，属于「用工具改历史」，不是修错。
 * 所以只接受点名的学科，一次一门或几门，写在改动说明里。
 *
 * 用法：
 *   node scripts/sync_textbook_meta_words.js --check 08-wuguan/13-kouqiang-zhengji-xue
 *   node scripts/sync_textbook_meta_words.js --write 08-wuguan/13-kouqiang-zhengji-xue [...]
 *
 *   # 按 standards/<slug>/rewrite-plan.json 里的 dept/subject 解析路径（不再猜科目编号）：
 *   node scripts/sync_textbook_meta_words.js --write --from-plan zhongyao-yaoji [...]
 *
 * 为什么加 --from-plan：科目编号各系不同名（生化是 07-shenghua-xue、针灸学是 16-zhenjiu-xue、
 * 药事管理学在中药系），按 slug 猜目录编号十次错五次，且错误的 key 会被静默跳过——
 * meta 里留着旧数、看板与 README 对不上，却不报红。plan 里的 dept/subject 才是权威。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const WRITE = args.includes('--write');
const CHECK = args.includes('--check') || !WRITE;
const CJK = /[\u4e00-\u9fa5]/g;
const FROM_PLAN = args.includes('--from-plan');
let keys = args.filter((a) => a.includes('/') && !a.startsWith('--'));
if (FROM_PLAN) {
  const slugs = args.filter((a) => !a.startsWith('--') && !a.includes('/'));
  keys = [];
  for (const slug of slugs) {
    const p = path.join(ROOT, 'standards', slug, 'rewrite-plan.json');
    if (!fs.existsSync(p)) {
      console.error(`✗ standards/${slug}/rewrite-plan.json 不存在`);
      continue;
    }
    const plan = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!plan.dept || !plan.subject) {
      console.error(`✗ ${slug} 的 plan 缺 dept/subject`);
      continue;
    }
    keys.push(`${plan.dept}/${plan.subject}`);
  }
}
if (!keys.length) {
  console.error('用法：--check|--write <dept>/<slug> [...]   （不接受 --all，理由见文件头）');
  process.exit(2);
}

let drift = 0;
for (const key of keys) {
  const [d, s] = key.split('/');
  const metaP = path.join(ROOT, 'departments', d, s, 'meta.json');
  const dir = path.join(ROOT, 'textbooks', d, s);
  if (!fs.existsSync(metaP) || !fs.existsSync(dir)) {
    console.error(`✗ ${key} 缺 meta.json 或教材目录`);
    continue;
  }
  const files = fs.readdirSync(dir).filter((f) => /^\d+-第\d+章-.*\.md$/.test(f));
  let hanzi = 0;
  for (const f of files) hanzi += (fs.readFileSync(path.join(dir, f), 'utf8').match(CJK) || []).length;
  const raw = fs.readFileSync(metaP, 'utf8');
  const meta = JSON.parse(raw);
  if (!meta.textbook) { console.error(`✗ ${key} meta 无 textbook 块`); continue; }
  const oldW = meta.textbook.words;
  const oldC = meta.textbook.chaptersWritten;
  if (oldW === hanzi && oldC === files.length) { console.log(`= ${key} 已一致（${hanzi} 字 / ${files.length} 章）`); continue; }
  drift += 1;
  console.log(`${CHECK ? '~' : '✓'} ${key} · words ${oldW} → ${hanzi} · 章 ${oldC} → ${files.length}`);
  if (WRITE) {
    fs.writeFileSync(metaP, raw
      .replace(/("chaptersWritten":\s*)\d+/, `$1${files.length}`)
      .replace(/("words":\s*)\d+/, `$1${hanzi}`));
  }
}
console.log(`\n${CHECK ? '[check] ' : ''}点名 ${keys.length} 门 · 需同步 ${drift}`);
process.exit(CHECK && drift ? 1 : 0);
