'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { verify, ARTIFACT } = require('./chain.js');

test('上游产出文件存在', () => {
  assert.ok(fs.existsSync(ARTIFACT), '上游 skill 不存在：' + ARTIFACT);
  assert.ok(fs.statSync(ARTIFACT).size > 500, '上游 skill 太短，谈不上复用');
});

test('上游 skill 名与上游章 slug 一致（moxing-pinggu-yu-xuanze）', () => {
  assert.equal(verify().name, 'moxing-pinggu-yu-xuanze');
});

test('上游 skill 带版本号（下游据此判断是否过期）', () => {
  assert.ok(verify().version, '上游 skill 缺 version');
});

test('上游 description 足够指导下游', () => {
  assert.ok(verify().description.length >= 30, '上游 description 太短');
});

test('链路返回的上游路径与本章读取路径自洽', () => {
  const r = verify();
  assert.equal(r.artifact, ARTIFACT);
  assert.ok(r.chars > 500);
});
