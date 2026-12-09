#!/usr/bin/env node
/**
 * scripts/check_anon_names.js —— 开源口径门：成稿层不得出现「实名现实专家 + 职务职称」。
 *
 * 为什么要有它：去名是一次性脚本跑出来的结果，没有回归门，下一次写作很容易又写回人名。
 * 判据两条（任一命中即红）：
 *   1. 姓名 + 职称：`[2-3 汉字](教授|院士|研究员|主任医师|副主任医师|国医大师|名老中医)`，
 *      且姓名以姓氏开头、不是机构词（大学/医院/学院…）、不在历史人物与噪声词白名单里；
 *   2. 黑名单裸名：`data/anon-denylist.json` 里存的是 **sha256 前 16 位**（不落明文姓名），
 *      正文里任何以姓氏开头的 2–3 字片段命中该集合即红——防止「王某某认为」这类无职称写法漏网。
 *
 * 扫描范围（我们写的层）：章正文 docs、quiz、教材源（不含 build）、讲稿 narration。
 * 不扫：standards/**（底本逐字原文，属引用说明）、sources/**（外部证据库）。
 *
 * 用法：node scripts/check_anon_names.js [--quiet]
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
const QUIET = process.argv.includes('--quiet');

// 姓名与职称必须同在一行：跨段落的「…再谈评估」+「名老中医的经验方」不是署名
// （旧式 \s 会跨换行匹配，实测在 06-guanli/14 第1章产生 2 处假阳性）
const TITLE = /([\u4e00-\u9fa5]{2,3})[ \t\u00a0]*(教授|院士|研究员|主任医师|副主任医师|国医大师|名老中医)/g;
const TITLE_KIND = {
  教授: '有关学者', 院士: '有关学者', 研究员: '有关研究人员',
  主任医师: '有关临床医师', 副主任医师: '有关临床医师',
  国医大师: '老一辈临床家', 名老中医: '老一辈临床家',
};

// 姓氏表：姓名必须以姓氏开头，否则视为片段（「有没有」「学终身」这类）
const SURNAMES = new Set(('赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜' +
  '戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕' +
  '郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞' +
  '熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯' +
  '昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊於惠甄曲家封' +
  '芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭历戎祖武符刘' +
  '景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴胥能苍双闻莘党翟谭贡劳逄姬' +
  '申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈' +
  '廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧殳沃利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾' +
  '毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公').split(''));
const COMPOUND = ['欧阳', '司马', '上官', '诸葛', '东方', '皇甫', '尉迟', '公孙', '慕容',
  '长孙', '宇文', '司徒', '端木', '独孤', '南宫', '西门'];

const BAD_PARTS = ['大学', '学院', '医院', '研究', '医药', '中医', '药科', '位', '的', '被',
  '编', '和', '与', '及', '是', '为', '在', '由', '请', '称', '名'];
const BAD_TAIL2 = new Set('式法行理度性化学术同等级家国'.split(''));
// 「国家级名老中医」「省级名中医」这类称号不是人名：末字是量级/类别词一律放过
const BAD_TAIL_ALL = new Set('级类型种项条位者员等届期代方部科系统'.split(''));
const STOP = new Set(['方式', '终身', '平行', '国家', '管理系', '家二级', '国具有', '于把', '于比',
  '余个', '家唐杰', '每个', '这个', '那个', '各科', '副高']);
// 常用词噪声：抽取时因「X 教授/团队」被抓进来的动宾结构（如「包括教授名单」「支持团队」）
const NOISE = new Set(['包括', '支持', '通过', '提供', '采用', '具有', '使用', '以及', '并且',
  '实现', '加强', '完善', '推动', '开展', '组织', '建立', '形成', '保障', '促进', '参与']);
// 历史人物与古籍作者：讲医史必须实名
const HISTORICAL = new Set(['张仲景', '华佗', '扁鹊', '李时珍', '孙思邈', '王清任', '吴鞠通', '叶天士',
  '薛生白', '喻嘉言', '张景岳', '朱丹溪', '刘完素', '李东垣', '张子和', '缪希雍', '傅青主', '徐大椿',
  '柯韵伯', '尤在泾', '吴又可', '王孟英', '雷少逸', '柳宝诒', '承淡安', '施今墨', '蒲辅周', '冉雪峰',
  '秦伯未', '岳美中', '朱橚', '滕硕', '刘醇', '陈修园', '唐宗海', '张锡纯', '曹颖甫', '余听鸿',
  '程钟龄', '汪昂', '杨继洲', '滑伯仁', '朱肱', '成无己', '方有执', '柯琴', '张志聪', '高世栻', '黄元御']);

const sha16 = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 16);

const denyPath = path.join(ROOT, 'data', 'anon-denylist.json');
let deny = new Set();
let allow = new Set();
if (fs.existsSync(denyPath)) {
  const j = JSON.parse(fs.readFileSync(denyPath, 'utf8'));
  deny = new Set(j.sha256_16 || []);
  allow = new Set(j.allow_sha256_16 || []);
}

const okName = (n) => {
  if (HISTORICAL.has(n) || STOP.has(n)) return false;
  if (BAD_TAIL_ALL.has(n[n.length - 1])) return false;
  if (n.length === 2 && BAD_TAIL2.has(n[n.length - 1])) return false;
  if (BAD_PARTS.some((b) => n.includes(b))) return false;
  if (COMPOUND.includes(n.slice(0, 2))) return true;
  return SURNAMES.has(n[0]);
};

function walk(dir, out, filter) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'node_modules' || e.name === 'build' || e.name === '.git') continue;
      walk(p, out, filter);
    } else if (filter(p)) out.push(p);
  }
}

const files = [];
for (const de of fs.readdirSync(path.join(ROOT, 'departments'), { withFileTypes: true })) {
  if (!de.isDirectory()) continue;
  walk(path.join(ROOT, 'departments', de.name), files, (p) =>
    (p.includes(path.sep + 'docs' + path.sep) && p.endsWith('.md')) || p.endsWith('quiz.json'));
}
walk(path.join(ROOT, 'textbooks'), files, (p) => p.endsWith('.md'));
walk(path.join(ROOT, 'platform', 'courses'), files, (p) =>
  p.includes(path.sep + 'narration' + path.sep) && p.endsWith('.json'));

// 外源证据层：只查「姓名 + 职称」（引用里的裸名是文献题名的一部分，不按黑名单判）
const citationFiles = [];
for (const base of [path.join(ROOT, 'sources'), path.join(ROOT, 'standards', 'semtensor')]) {
  walk(base, citationFiles, (p) => /\.(md|json|txt)$/.test(p));
}

const violations = [];
for (const file of [...files, ...citationFiles]) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { continue; }
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const citationOnly = citationFiles.includes(file);

  // 判据 1：姓名 + 职称
  TITLE.lastIndex = 0;
  let m;
  while ((m = TITLE.exec(text)) !== null) {
    const name = m[1];
    if (!okName(name)) continue;
    const line = text.slice(0, m.index).split('\n').length;
    violations.push({ file: rel, line, kind: '姓名+职称', hit: m[0], fix: TITLE_KIND[m[2]] || '有关学者' });
  }

  // 判据 2：黑名单裸名（引用层不判，文献题名里的裸名属引用说明）
  if (deny.size && !citationOnly) {
    const ATTR = /(认为|指出|强调|提出|主张|团队)/g;
    let a;
    while ((a = ATTR.exec(text)) !== null) {
      for (const len of [2, 3]) {
        const start = a.index - len;
        if (start < 0) continue;
        const cand = text.slice(start, a.index);
        if (cand.length < len) continue;
        if (!/^[\u4e00-\u9fa5]+$/.test(cand)) continue;
        if (!SURNAMES.has(cand[0]) && !COMPOUND.some((c) => cand.startsWith(c))) continue;
        if (NOISE.has(cand)) continue;
        if (!deny.has(sha16(cand))) continue;
        if (allow.has(sha16(cand))) continue;
        const line = text.slice(0, start).split('\n').length;
        violations.push({ file: rel, line, kind: '黑名单裸名', hit: cand, fix: '有关学者' });
      }
    }
  }
}

if (violations.length) {
  console.error(`\n✗ 实名回归门：${violations.length} 处命中（${new Set(violations.map((v) => v.file)).size} 个文件）`);
  for (const v of violations.slice(0, QUIET ? 10 : 40)) {
    console.error(`  ${v.file}:${v.line}  [${v.kind}] 「${v.hit}」→ 改「${v.fix}」`);
  }
  if (violations.length > 40) console.error(`  … 其余 ${violations.length - 40} 处略`);
  console.error('\n口径：成稿层不署实名与职务职称；来源写进「资料来源（主要参考）」。');
  process.exit(1);
}

// 反向守卫：底本层必须保留原著署名（去名脚本不许越界到这里）
const dibenFiles = [];
for (const base of [path.join(ROOT, 'standards')]) {
  if (!fs.existsSync(base)) continue;
  for (const de of fs.readdirSync(base, { withFileTypes: true })) {
    if (!de.isDirectory()) continue;
    for (const name of ['units.json', '底本.json']) {
      const p = path.join(base, de.name, name);
      if (fs.existsSync(p)) dibenFiles.push(p);
    }
  }
}
let dibenHits = 0;
const dibenScanned = [];
for (const p of dibenFiles) {
  let t = '';
  try { t = fs.readFileSync(p, 'utf8'); } catch { continue; }
  dibenScanned.push(p);
  TITLE.lastIndex = 0;
  let m;
  while ((m = TITLE.exec(t)) !== null) dibenHits += 1;
}
if (dibenScanned.length && dibenHits === 0) {
  console.error(`\n✗ 底本层被误去名：${dibenScanned.length} 个 units/底本 文件里一处原著署名都没有。`);
  console.error('  口径：底本是逐字原文，署名保留才可溯源（见 docs/开源与署名口径.md）。');
  process.exit(1);
}

console.log(`✓ 实名回归门通过：扫描 ${files.length} 个文件 · 黑名单 ${deny.size} 条 · 0 处命中`);
console.log(`  底本层署名保留：${dibenHits} 处 / ${dibenScanned.length} 文件（逐字原文，可溯源；去名不到这一层）`);
