'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { verify } = require('./chain.js');

test('本章能复用上一章（moxing-pinggu-yu-xuanze）的产出', () => {
  const r = verify();
  assert.equal(r.name, 'moxing-pinggu-yu-xuanze');
  assert.ok(r.chars > 500, '上游 skill 太短，谈不上复用');
  assert.ok(r.description.length >= 30, '上游 skill 的 description 不足以指导本章');
  assert.ok(r.version, '上游 skill 应有版本号，便于下游判断是否过期');
});
