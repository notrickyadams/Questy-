'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { dayKey, nextStreak, currentStreak, nextCombo } = require('../src/shared/streak');
const { computeReward, streakBonusPct, comboBonusPct } = require('../src/shared/xp');
const { rollLoot, ITEMS } = require('../src/shared/loot');

const at = (d, h = 12, m = 0) => new Date(2026, 10, d, h, m).getTime(); // Nov 2026, local time
const MIN = 60000;

test('streak: first ever completion starts at 1', () => {
  assert.equal(nextStreak({}, at(22)), 1);
});

test('streak: more quests the same day keep it', () => {
  assert.equal(nextStreak({ streak: 3, lastCompletionDay: dayKey(at(22, 9)) }, at(22, 23)), 3);
});

test('streak: next calendar day adds one, even across midnight', () => {
  assert.equal(nextStreak({ streak: 3, lastCompletionDay: dayKey(at(22, 23, 59)) }, at(23, 0, 1)), 4);
});

test('streak: a missed day starts over', () => {
  assert.equal(nextStreak({ streak: 9, lastCompletionDay: dayKey(at(20)) }, at(22)), 1);
});

test('streak: month boundary counts as consecutive', () => {
  const oct31 = new Date(2026, 9, 31, 20).getTime();
  const nov1 = new Date(2026, 10, 1, 8).getTime();
  assert.equal(nextStreak({ streak: 2, lastCompletionDay: dayKey(oct31) }, nov1), 3);
});

test('streak shown: alive through yesterday, 0 after a missed day', () => {
  const p = { streak: 5, lastCompletionDay: dayKey(at(21)) };
  assert.equal(currentStreak(p, at(21)), 5);
  assert.equal(currentStreak(p, at(22)), 5);
  assert.equal(currentStreak(p, at(23)), 0);
  assert.equal(currentStreak({}, at(22)), 0);
});

test('streak multiplier: +10% per day after the first, capped at +50%', () => {
  assert.deepEqual([0, 1, 2, 3, 6, 7, 30].map(streakBonusPct), [0, 0, 10, 20, 50, 50, 50]);
});

test('combo: within 30 minutes builds, longer gap resets', () => {
  assert.equal(nextCombo({}, at(22)), 1);
  assert.equal(nextCombo({ combo: 1, lastCompletionAt: at(22, 12, 0) }, at(22, 12, 30)), 2);
  assert.equal(nextCombo({ combo: 4, lastCompletionAt: at(22, 12, 0) }, at(22, 12, 10)), 5);
  assert.equal(nextCombo({ combo: 4, lastCompletionAt: at(22, 12, 0) }, at(22, 12, 0) + 30 * MIN + 1), 1);
  assert.equal(nextCombo({ combo: 2, lastCompletionAt: at(22, 13) }, at(22, 12)), 1, 'clock went back');
});

test('combo bonus: +10% per step, capped at +30%', () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(comboBonusPct), [0, 10, 20, 30, 30]);
});

test('reward adds bonuses together on the base XP', () => {
  assert.equal(computeReward({ size: 'medium' }).xp, 25);
  const r = computeReward({ size: 'boss' }, { streak: 3, combo: 2, focus: true }); // +20 +10 +25 = +55%
  assert.equal(r.xp, 93);
  assert.deepEqual(r.bonuses.map((b) => [b.kind, b.pct]), [['streak', 20], ['combo', 10], ['focus', 25]]);
  assert.equal(computeReward({ size: 'small' }, { streak: 10, combo: 10, focus: true }).xp, 21); // +105%
});

test('loot: 20% chance, only items you do not own', () => {
  assert.equal(rollLoot([], () => 0.2), null);
  assert.equal(rollLoot([], () => 0.99), null);
  const seq = [0.19, 0];
  assert.equal(rollLoot([], () => seq.shift()).id, ITEMS[0].id);
  const owned = ITEMS.slice(0, -1).map((i) => i.id);
  assert.equal(rollLoot(owned, () => 0.1).id, ITEMS[ITEMS.length - 1].id);
  assert.equal(rollLoot(ITEMS.map((i) => i.id), () => 0), null);
});

test('loot: drop rate is about 20% over many rolls', () => {
  let seed = 42;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  let drops = 0;
  for (let i = 0; i < 10000; i++) if (rollLoot([], rng)) drops++;
  assert.ok(drops > 1800 && drops < 2200, `got ${drops}`);
});
