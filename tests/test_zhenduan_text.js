'use strict';
/**
 * 《中医诊断学》教材底本指纹门
 *   1. 母本 sha256 与 底本.json 记录一致
 *   2. 6 章 / 24 节 / 94 小节 / 1,965 段 / 187,517 字（第五版扫描件），且各章明细自洽
 *   3. 编号体系（第N章 / N.M / N.M.K / N.M.K.J）不乱，小节必须挂在所属节下
 *   4. 病证单元层 bzu.json：ICD 38 条 / BZU 26 条，与工作簿层（底本-qhzy.json）同源
 *   5. 引用格式：「教材·第N章·M.M」，不得写「底本·」「原文·」
 */

const assert = require('node:assert');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'standards', 'zhenduan');
const DOC = JSON.parse(fs.readFileSync(path.join(DIR, '底本.json'), 'utf8'));
const QHZY = JSON.parse(fs.readFileSync(path.join(DIR, '底本-qhzy.json'), 'utf8'));
const BZU = JSON.parse(fs.readFileSync(path.join(DIR, 'bzu.json'), 'utf8'));

function sha256(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

test('母本 sha256 与记录一致（换版必须重跑 build_zhenduan_scan_text.py）', () => {
  assert.ok(fs.existsSync(DOC.source.path), `母本不存在：${DOC.source.path}`);
  assert.strictEqual(sha256(DOC.source.path), DOC.source.sha256);
  // 病证单元层 bzu.json 来自工作簿层（qhzy 表），归在底本-qhzy.json 名下溯源；
  // 第五版扫描件是正文底本，两者不同源，不能互相钉。
  assert.strictEqual(BZU.source.sha256, QHZY.source.sha256, '病证单元层必须与工作簿底本同源');
});

test('规模：6 章 / 24 节 / 94 小节 / 1,965 段 / 187,517 字', () => {
  const c = DOC.counts;
  assert.strictEqual(c.chapters, 6);
  assert.strictEqual(c.secs, 24);
  assert.strictEqual(c.subs, 94);
  assert.strictEqual(c.paras, 1965);
  assert.strictEqual(c.chars, 187517);
});

test('各章明细之和等于总数（不重不漏）', () => {
  const sum = (k) => DOC.chapters.reduce((n, ch) => n + ch.counts[k], 0);
  for (const k of ['secs', 'subs', 'paras', 'chars']) assert.strictEqual(sum(k), DOC.counts[k], k);
});

test('章号 1..6 连续；节号 N.M 与章节一致；小节父节存在', () => {
  assert.deepStrictEqual(DOC.chapters.map((c) => Number(c.no)), Array.from({ length: 6 }, (_, i) => i + 1));
  for (const c of DOC.chapters) {
    for (const s of c.secs) {
      assert.match(s.no, /^\d+\.\d+$/);
      assert.strictEqual(s.no.split('.')[0], c.no);
      for (const sub of s.subs) {
        assert.match(sub.no, /^\d+\.\d+\.\d+$/);
        assert.strictEqual(sub.no.split('.').slice(0, 2).join('.'), s.no, `${sub.no} 挂错节`);
      }
    }
  }
});

test('分章字数（绪论 8,220 / 四诊 64,144 / 八纲 12,653 / 辨证 45,281 / 病案 7,582 / 附篇 49,637）', () => {
  const by = Object.fromEntries(DOC.chapters.map((c) => [String(c.no), c.counts.chars]));
  assert.deepStrictEqual(by, {
    '1': 8220, '2': 64144, '3': 12653, '4': 45281, '5': 7582, '6': 49637,
  });
  const sum = Object.values(by).reduce((n, v) => n + v, 0);
  assert.strictEqual(sum, DOC.counts.chars, '各章之和必须等于总字数');
});

test('病证单元层：ICD 命名 38 条 · BZU 26 条（含 1 行说明已过滤）', () => {
  assert.strictEqual(BZU.icd.length, 38);
  assert.strictEqual(BZU.units.length, 26);
  assert.deepStrictEqual(BZU.skipped, ['说明'], '非 BZU 行必须留账，不许静默丢弃');
  for (const x of BZU.icd) assert.ok(x.code && x.name, `ICD 行缺字段：${JSON.stringify(x).slice(0, 60)}`);
  for (const u of BZU.units) {
    assert.ok(u.bzu && u.bing && u.zheng, `BZU 行缺字段：${JSON.stringify(u).slice(0, 60)}`);
    assert.match(u.bzu, /^BZ-B\d+-Z\d+$/);
  }
});

test('BZU 覆盖 18 个病 / 16 个证（证候层可检索）', () => {
  const bing = new Set(BZU.units.map((u) => u.bing.split(' ')[0]));
  const zheng = new Set(BZU.units.map((u) => u.zheng));
  assert.strictEqual(bing.size, 18);
  assert.strictEqual(zheng.size, 16);
});

test('引用格式：产物里不得出现「底本·N.M」「原文·N.M」', () => {
  const dirs = fs.readdirSync(path.join(ROOT, 'departments', '01-zhongyi', '05-zhongyi-zhen-duan-xue', 'chapters'));
  for (const d of dirs) {
    const f = path.join(ROOT, 'departments', '01-zhongyi', '05-zhongyi-zhen-duan-xue', 'chapters', d, 'docs', 'zh.md');
    if (!fs.existsSync(f)) continue;
    const md = fs.readFileSync(f, 'utf8');
    assert.ok(!/底本·\d+\.\d/.test(md), `${d} 出现「底本·」式引用`);
    assert.ok(!/原文·\d+\.\d/.test(md), `${d} 出现「原文·」式引用`);
    assert.ok(/教材·第\d+章/.test(md) || /《中医诊断学·第\d+章/.test(md), `${d} 缺章级引用`);
  }
});
