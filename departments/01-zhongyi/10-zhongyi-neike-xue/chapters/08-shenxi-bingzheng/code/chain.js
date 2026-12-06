'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../07-ganxi-bingzheng/outputs/skill-ganxi-bingzheng.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（ganxi-bingzheng）的核心判据，逐字
const INHERITED = {
  "criterion": "同一个病人可以从胁痛走到积聚、再走到鼓胀，但不会从胁痛走到中风：前者是沿着「用」的链条加深，后者要走「体」的另一条通道。",
  "use": "上一章说病与病之间有「走得通」与「走不通」两种关系；本章三条通道（水、溺、精）正是这条分界。"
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
