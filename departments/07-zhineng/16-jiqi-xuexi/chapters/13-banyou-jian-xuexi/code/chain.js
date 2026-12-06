'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../12-jisuan-xuexi-lilun/outputs/skill-jisuan-xuexi-lilun.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（jisuan-xuexi-lilun）的核心判据，逐字
const INHERITED = {
  "criterion": "界对 $|\\mathcal{H}|$ 极不敏感，这是它的第一个好消息，也是它最大的无力之处：当 $|\\mathcal{H}|$ 是无穷时（任何连续参数的模型），这个式子根本写不出来。",
  "use": "上一章说假设空间是组合数；本章补一条更冷的判断：泛化界对假设空间大小极不敏感，多给假设并不自动换来更紧的界。"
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
