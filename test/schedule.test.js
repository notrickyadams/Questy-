'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  MINUTE, clampInterval, firstDue, isDue, dueQuests, nextAfterFire, snoozeUntil,
} = require('../src/shared/schedule');
const { actionUrl, findActionUrl, parseAction } = require('../src/main/protocol');

const T = 1_700_000_000_000;

test('first reminder is one interval after adding', () => {
  assert.equal(firstDue(T, 60), T + 60 * MINUTE);
  assert.equal(firstDue(T, 15), T + 15 * MINUTE);
});

test('interval is clamped to 1 minute .. 24 hours, default 60', () => {
  assert.equal(clampInterval(0), 60);
  assert.equal(clampInterval('abc'), 60);
  assert.equal(clampInterval(0.4), 60);
  assert.equal(clampInterval(5000), 1440);
  assert.equal(clampInterval('30'), 30);
});

test('due detection is inclusive and ignores cancelled reminders', () => {
  assert.equal(isDue({ reminderDueAt: T }, T), true);
  assert.equal(isDue({ reminderDueAt: T + 1 }, T), false);
  assert.equal(isDue({ reminderDueAt: null }, T), false);
  assert.equal(isDue({}, T), false);
});

test('overdue quests come back oldest first', () => {
  const qs = [
    { id: 'a', reminderDueAt: T - 10 },
    { id: 'b', reminderDueAt: T + 10 },
    { id: 'c', reminderDueAt: T - 500 },
    { id: 'd', reminderDueAt: null },
  ];
  assert.deepEqual(dueQuests(qs, T).map((q) => q.id), ['c', 'a']);
});

test('repeat schedules from now (no backlog after sleep); once-only cancels', () => {
  assert.equal(nextAfterFire(T, { repeatReminders: true, reminderIntervalMin: 60 }), T + 60 * MINUTE);
  assert.equal(nextAfterFire(T, { repeatReminders: false, reminderIntervalMin: 60 }), null);
  assert.equal(nextAfterFire(T), T + 60 * MINUTE);
});

test('snooze is 15 minutes', () => {
  assert.equal(snoozeUntil(T), T + 15 * MINUTE);
});

test('notification links round-trip', () => {
  assert.deepEqual(parseAction(actionUrl('snooze', 'abc-123')), { op: 'snooze', id: 'abc-123' });
  assert.deepEqual(parseAction('questpet://complete/?id=q1'), { op: 'complete', id: 'q1' });
  assert.deepEqual(parseAction('QUESTPET://Start?id=q1'), { op: 'start', id: 'q1' });
  assert.deepEqual(parseAction('questpet://open'), { op: 'open', id: null });
});

test('notification links reject anything unexpected', () => {
  assert.equal(parseAction('questpet://delete?id=q1'), null);
  assert.equal(parseAction('questpet://complete'), null);
  assert.equal(parseAction('questpet://complete?id=../../x'), null);
  assert.equal(parseAction('https://complete?id=q1'), null);
  assert.equal(parseAction('not a url'), null);
});

test('finds the link among launch arguments', () => {
  assert.equal(findActionUrl(['electron.exe', '.', 'questpet://open']), 'questpet://open');
  assert.equal(findActionUrl(['electron.exe', '.', '--smoke']), null);
  assert.equal(findActionUrl(undefined), null);
});
