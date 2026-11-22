'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  xpToNext, totalXpForLevel, evolutionStage, levelFromXp, computeReward,
} = require('../src/shared/xp');

test('level curve is 100 * level^1.4', () => {
  assert.equal(xpToNext(1), 100);
  assert.equal(xpToNext(2), 264);
  assert.equal(xpToNext(3), 466);
  assert.equal(xpToNext(10), Math.round(100 * 10 ** 1.4));
});

test('each level costs more than the last', () => {
  for (let l = 1; l < 50; l++) assert.ok(xpToNext(l + 1) > xpToNext(l), `level ${l}`);
});

test('levelFromXp at and around thresholds', () => {
  assert.deepEqual(levelFromXp(0), { level: 1, totalXp: 0, intoLevel: 0, needed: 100, progress: 0, stage: 0 });
  assert.equal(levelFromXp(99).level, 1);
  assert.equal(levelFromXp(100).level, 2);
  assert.equal(levelFromXp(100).intoLevel, 0);
  assert.equal(levelFromXp(363).level, 2);
  assert.equal(levelFromXp(364).level, 3);
});

test('levelFromXp and totalXpForLevel agree', () => {
  for (let l = 1; l <= 30; l++) {
    assert.equal(levelFromXp(totalXpForLevel(l)).level, l);
    if (l > 1) assert.equal(levelFromXp(totalXpForLevel(l) - 1).level, l - 1);
  }
});

test('bad XP values are treated as zero', () => {
  assert.equal(levelFromXp(-50).level, 1);
  assert.equal(levelFromXp(NaN).totalXp, 0);
  assert.equal(levelFromXp(undefined).level, 1);
});

test('evolution stages change at levels 5, 10 and 20', () => {
  assert.equal(evolutionStage(1), 0);
  assert.equal(evolutionStage(4), 0);
  assert.equal(evolutionStage(5), 1);
  assert.equal(evolutionStage(9), 1);
  assert.equal(evolutionStage(10), 2);
  assert.equal(evolutionStage(19), 2);
  assert.equal(evolutionStage(20), 3);
  assert.equal(evolutionStage(99), 3);
});

test('reward is the base XP for the quest size', () => {
  assert.equal(computeReward({ size: 'small' }).xp, 10);
  assert.equal(computeReward({ size: 'medium' }).xp, 25);
  assert.equal(computeReward({ size: 'boss' }).xp, 60);
});
