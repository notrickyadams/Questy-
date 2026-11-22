'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeFilename, uniqueName } = require('../src/shared/sanitize');

test('Windows-illegal characters are replaced', () => {
  assert.equal(sanitizeFilename('a<b>c:d"e/f\\g|h?i*j'), 'a-b-c-d-e-f-g-h-i-j');
  assert.equal(sanitizeFilename('tab\there\nnewline'), 'tab-here-newline');
});

test('characters that break Obsidian links are replaced', () => {
  assert.equal(sanitizeFilename('Fix [[bug]] #12 ^x'), 'Fix --bug-- -12 -x');
});

test('trailing dots and spaces are removed', () => {
  assert.equal(sanitizeFilename('Finish it...'), 'Finish it');
  assert.equal(sanitizeFilename('  spaced  out  '), 'spaced out');
});

test('reserved device names get an underscore', () => {
  assert.equal(sanitizeFilename('CON'), 'CON_');
  assert.equal(sanitizeFilename('nul'), 'nul_');
  assert.equal(sanitizeFilename('com1.txt'), 'com1.txt_');
  assert.equal(sanitizeFilename('console'), 'console');
});

test('empty or all-symbol names fall back', () => {
  assert.equal(sanitizeFilename(''), 'Untitled');
  assert.equal(sanitizeFilename('???'), 'Untitled');
  assert.equal(sanitizeFilename('...'), 'Untitled');
  assert.equal(sanitizeFilename(null), 'Untitled');
});

test('long names are cut without splitting emoji', () => {
  const s = sanitizeFilename('🐉'.repeat(150));
  assert.equal(Array.from(s).length, 100);
  assert.ok(!/[\uD800-\uDBFF]$/.test(s), 'no dangling surrogate');
  assert.equal(sanitizeFilename('word '.repeat(40)).endsWith(' '), false);
});

test('unicode and accents are kept', () => {
  assert.equal(sanitizeFilename('Café über naïve 日本'), 'Café über naïve 日本');
});

test('duplicate names get (2), (3)...', () => {
  const taken = new Set(['Task.md', 'Task (2).md']);
  assert.equal(uniqueName('Task', '.md', (n) => !taken.has(n)), 'Task (3).md');
  assert.equal(uniqueName('Other', '.md', (n) => !taken.has(n)), 'Other.md');
});
