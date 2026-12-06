'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../06-piwei-bingzheng/outputs/skill-piwei-bingzheng.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（piwei-bingzheng）的核心判据，逐字
const INHERITED = {
  "criterion": "受纳太过而腐熟不及，是胃痛与痞满；受纳之物不能下行而上逆，是呕吐与呃逆；受纳的通路本身被阻，是噎膈。",
  "use": "上一章把九病摆在一条通道的卡点上；本章换成四层归位（气、血、水、风），同一思路：先定位置，再谈病名。"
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
