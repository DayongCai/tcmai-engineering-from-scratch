'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../09-julei/outputs/skill-julei.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（julei）的核心判据，逐字
const INHERITED = {
  "criterion": "内部指标有一个致命局限：它们奖励「球形、等大小、分离清楚」的结构，因为它们的定义里就带着欧氏几何。",
  "use": "上一章提醒聚类指标偏好某种几何形状；本章的 PCA 同样是一种偏好——只找方差最大的线性方向，对非线性结构视而不见。"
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
