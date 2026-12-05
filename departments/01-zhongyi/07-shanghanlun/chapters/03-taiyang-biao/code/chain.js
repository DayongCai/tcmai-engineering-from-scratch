'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../02-liujing-kuangjia/outputs/skill-liujing-kuangjia.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（liujing-kuangjia）的核心判据，逐字
const INHERITED = {
  "criterion": "把这句话回底本检索，命中唯一才落行；命中 0 条就落「缺」，不许落「义近」",
  "use": "上一章定了落行规则——命中唯一才落行，命中 0 条落「缺」，不许落「义近」；本章 129 条异体字「发热」就是在这条规则下逐条判的。"
};

function upstreamCriteria() {
  const raw = fs.readFileSync(ARTIFACT, 'utf8');
  const m = raw.match(/##\s*核心判据\s*\n([\s\S]*?)(?=\n##\s|$)/);
  if (!m) throw new Error('上游 skill 缺「核心判据」节：' + ARTIFACT);
  return m[1].split('\n').map((l) => l.replace(/^-\s*/, '').trim()).filter(Boolean);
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
    docHasSection: /##\s*承接上一章/.test(doc),
  };
}

module.exports = { verify, upstreamCriteria, INHERITED, ARTIFACT, DOC };
