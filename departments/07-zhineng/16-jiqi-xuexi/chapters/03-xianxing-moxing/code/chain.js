'use strict';
/**
 * chain.js —— 本章对上一章产出的复用（试点闭环，见 scripts/reuse_chain.js）
 *
 * 为什么要有这个文件：上一章交出的 skill 如果没人用，它就只是「作业痕迹」。
 * 这里把上游 skill 的 frontmatter 读进来、校验过、再导出给本章用——
 * 引用一旦断了，chain.test.js 会红，交付门也看得见。
 */
const fs = require('fs');
const path = require('path');

const ARTIFACT = path.resolve(__dirname, '../../02-moxing-pinggu-yu-xuanze/outputs/skill-moxing-pinggu-yu-xuanze.md');

function verify() {
  const raw = fs.readFileSync(ARTIFACT, 'utf8');
  const fm = raw.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) throw new Error('上游产出缺 frontmatter：' + ARTIFACT);
  const name = (fm[1].match(/^name:\s*(.+)$/m) || [])[1];
  const version = (fm[1].match(/^version:\s*(.+)$/m) || [])[1];
  const description = (fm[1].match(/^description:\s*(.+)$/m) || [])[1];
  if (!name || name.trim() !== 'moxing-pinggu-yu-xuanze') throw new Error('上游 skill 名不符：' + name);
  if (!version) throw new Error('上游 skill 缺 version');
  if (!description || description.length < 30) throw new Error('上游 skill 的 description 太短，无法复用');
  return { artifact: ARTIFACT, name: name.trim(), version: version.trim(), chars: raw.length, description: description.trim() };
}

module.exports = { verify, ARTIFACT };
