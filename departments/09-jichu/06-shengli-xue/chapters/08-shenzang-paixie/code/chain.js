'use strict';
/**
 * chain.js —— 本章对上一章判据的承接（见 scripts/reuse_chain.js）
 *
 * 不是「读一下文件」，是「把上一章的一条核心判据逐字接过来，并在本章正文里落地」。
 * 上游改一个字、本章删掉承接段，chain.test.js 都会红。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../07-nengliang-tiwen/outputs/skill-nengliang-tiwen.md');
const DOC = path.resolve(__dirname, '../docs/zh.md');

// 上一章（nengliang-tiwen）的核心判据，逐字
const INHERITED = {
  "criterion": "调定点是一个「比较」的位置，不是一个「读数」的位置：偏离的方向决定效应的方向，偏离的大小决定效应的强弱，但强弱这一维在本书里被整段拿掉了。",
  "use": "上一章把调节说成「比较」而不是「读数」；本章的肾排泄同样是比较：滤过、重吸收、分泌三项各自的差。"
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
