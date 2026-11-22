'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { clampToArea, defaultPosition, expandedBounds, isValidPoint, COLLAPSED } = require('../src/main/geometry');

const AREA = { x: 0, y: 0, width: 1920, height: 1040 };

test('clamps a position fully inside the work area', () => {
  assert.deepEqual(clampToArea({ x: -50, y: 2000 }, COLLAPSED, AREA), { x: 0, y: 944 });
  assert.deepEqual(clampToArea({ x: 100, y: 100 }, COLLAPSED, AREA), { x: 100, y: 100 });
});

test('works on a second monitor with an offset work area', () => {
  const right = { x: 1920, y: 0, width: 2560, height: 1400 };
  assert.deepEqual(clampToArea({ x: 1800, y: 50 }, COLLAPSED, right), { x: 1920, y: 50 });
});

test('default position is bottom-right with a margin', () => {
  assert.deepEqual(defaultPosition(AREA), { x: 1920 - 96 - 24, y: 1040 - 96 - 24 });
});

test('board opens to the right when it fits, keeping the sprite in place', () => {
  const r = expandedBounds({ x: 100, y: 100 }, AREA);
  assert.equal(r.anchor, 'left');
  assert.deepEqual(r.bounds, { x: 100, y: 100, width: 360, height: 520 });
});

test('board opens to the left near the right edge, sprite stays in place', () => {
  const r = expandedBounds({ x: 1800, y: 100 }, AREA);
  assert.equal(r.anchor, 'right');
  assert.equal(r.bounds.x + r.bounds.width, 1800 + 96);
});

test('board shifts up near the bottom edge so it stays on screen', () => {
  const r = expandedBounds({ x: 100, y: 900 }, AREA);
  assert.equal(r.bounds.y, 1040 - 520);
});

test('reminder bubble opens beside the pet without moving it', () => {
  const { alertBounds } = require('../src/main/geometry');
  const left = alertBounds({ x: 100, y: 500 }, AREA);
  assert.equal(left.side, 'right');
  assert.deepEqual(left.bounds, { x: 100, y: 500, width: 300, height: 96 });
  const right = alertBounds({ x: 1800, y: 500 }, AREA);
  assert.equal(right.side, 'left');
  assert.equal(right.bounds.x + right.bounds.width, 1800 + 96);
});

test('isValidPoint rejects missing or partial positions', () => {
  assert.equal(isValidPoint({ x: null, y: null }), false);
  assert.equal(isValidPoint(undefined), false);
  assert.equal(isValidPoint({ x: 0, y: 0 }), true);
});
