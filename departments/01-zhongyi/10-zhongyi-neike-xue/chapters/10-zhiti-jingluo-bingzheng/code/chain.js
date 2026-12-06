'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../09-qixue-jinye-bingzheng/outputs/skill-qixue-jinye-bingzheng.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（qixue-jinye-bingzheng）的核心判据，逐字
const INHERITED = {
  "criterion": "这意味着「证名」这个字段既不能当唯一键，也不能当外键——键必须是（病，证）二元组，而「同证异方」说明连二元组也不足以解释选方：齿衄的阴虚火旺要凉血止血，汗证的阴虚火旺要滋阴降火兼固表，病位不同，方随位变。",
  "use": "上一章把键定成（病，证）二元组；本章的结构假设与它相反，一套抽取器不可能两章都写好。"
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
