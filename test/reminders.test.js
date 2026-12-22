'use strict';

const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../src/main/store');
const { createQuestService } = require('../src/main/questService');
const { createReminderEngine } = require('../src/main/reminders');
const { MINUTE } = require('../src/shared/schedule');

const DEFAULTS = {
  quests: [], history: [], progress: { totalXp: 0, streak: 0 },
  settings: { reminderIntervalMin: 60, repeatReminders: true },
};

function setup({ seed, settings } = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'questpet-r-')), 'questpet.json');
  if (seed) fs.writeFileSync(file, JSON.stringify(seed));
  const clock = { t: 1_700_000_000_000 };
  const store = createStore(file, DEFAULTS);
  if (settings) store.update((s) => Object.assign(s.settings, settings));
  let n = 0;
  const service = createQuestService(store, { now: () => clock.t, newId: () => `q${++n}`, lootRng: () => 0.99 });
  const fired = [];
  const sounds = [];
  const engine = createReminderEngine({
    service,
    now: () => clock.t,
    soundEveryMs: () => store.get().settings.reminderIntervalMin * MINUTE,
    fire: (q, { sound }) => { fired.push(q.id); if (sound) sounds.push(q.id); },
  });
  return { sounds, file, store, service, engine, fired, clock, advance: (ms) => { clock.t += ms; } };
}

test('adding a quest schedules a reminder one interval later', () => {
  const { service, clock } = setup();
  const { quest } = service.add({ title: 'Read', size: 'small' });
  assert.equal(quest.reminderDueAt, clock.t + 60 * MINUTE);
});

test('the interval setting is used for new quests', () => {
  const { service, clock } = setup({ settings: { reminderIntervalMin: 20 } });
  assert.equal(service.add({ title: 'Read', size: 'small' }).quest.reminderDueAt, clock.t + 20 * MINUTE);
});

test('nothing fires before the due time; it fires once due, and repeats an hour later', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance, clock } = setup();
  const { quest } = service.add({ title: 'Read', size: 'small' });
  advance(59 * MINUTE);
  engine.tick();
  assert.deepEqual(fired, []);
  advance(1 * MINUTE);
  engine.tick();
  assert.deepEqual(fired, ['q1']);
  const after = service.get(quest.id);
  assert.equal(after.reminderDueAt, clock.t + 60 * MINUTE);
  assert.equal(after.reminderCount, 1);
  engine.tick(); // same moment: not again
  t.mock.timers.tick(5000);
  assert.deepEqual(fired, ['q1']);
});

test('once-only setting does not repeat', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance } = setup({ settings: { repeatReminders: false } });
  service.add({ title: 'Read', size: 'small' });
  advance(60 * MINUTE);
  engine.tick();
  assert.equal(service.get('q1').reminderDueAt, null);
  advance(5 * 60 * MINUTE);
  t.mock.timers.tick(5000);
  engine.tick();
  assert.deepEqual(fired, ['q1']);
});

test('several overdue reminders fire 4 seconds apart, oldest first', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance } = setup();
  service.add({ title: 'A', size: 'small' });
  advance(MINUTE);
  service.add({ title: 'B', size: 'small' });
  advance(MINUTE);
  service.add({ title: 'C', size: 'small' });
  advance(3 * 60 * MINUTE); // e.g. the PC slept for 3 hours
  engine.tick();
  assert.deepEqual(fired, ['q1']);
  t.mock.timers.tick(3999);
  assert.deepEqual(fired, ['q1']);
  t.mock.timers.tick(1);
  assert.deepEqual(fired, ['q1', 'q2']);
  t.mock.timers.tick(4000);
  assert.deepEqual(fired, ['q1', 'q2', 'q3']);
});

test('completing or deleting cancels a queued reminder', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance } = setup();
  service.add({ title: 'A', size: 'small' });
  service.add({ title: 'B', size: 'small' });
  service.add({ title: 'C', size: 'small' });
  advance(61 * MINUTE);
  engine.tick();
  service.complete('q2');
  service.remove('q3');
  t.mock.timers.tick(20000);
  assert.deepEqual(fired, ['q1']);
  advance(120 * MINUTE);
  engine.tick();
  t.mock.timers.tick(20000);
  assert.deepEqual(fired, ['q1', 'q1']);
});

test('snooze pushes the reminder 15 minutes out', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance } = setup();
  service.add({ title: 'A', size: 'small' });
  advance(60 * MINUTE);
  engine.tick();
  service.snooze('q1');
  advance(14 * MINUTE);
  t.mock.timers.tick(5000);
  engine.tick();
  assert.deepEqual(fired, ['q1']);
  advance(MINUTE);
  engine.tick();
  assert.deepEqual(fired, ['q1', 'q1']);
});

test('due times survive a restart, and overdue ones fire on launch', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const first = setup();
  first.service.add({ title: 'Persist', size: 'boss' });
  const saved = JSON.parse(fs.readFileSync(first.file, 'utf8'));
  // "Reboot" two hours later.
  const later = setup({ seed: saved });
  later.clock.t = first.clock.t + 2 * 60 * MINUTE;
  later.engine.start();
  later.engine.stop();
  assert.deepEqual(later.fired, ['q1']);
});

test('quests saved before reminders existed get one from their creation time', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const created = 1_700_000_000_000 - 3 * 60 * MINUTE;
  const { service, engine, fired } = setup({
    seed: { quests: [{ id: 'old', title: 'Old', size: 'small', status: 'open', createdAt: created }] },
  });
  assert.equal(service.get('old').reminderDueAt, created + 60 * MINUTE);
  engine.tick();
  assert.deepEqual(fired, ['old']);
});

test('no reminder during a focus session on that quest; it comes when the session ends', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, advance } = setup();
  service.add({ title: 'Deep', size: 'small' });
  advance(50 * MINUTE);
  const { focus } = service.start('q1');
  advance(15 * MINUTE); // reminder was due at 60 min, focus runs until 75
  engine.tick();
  assert.deepEqual(fired, []);
  assert.equal(service.get('q1').reminderDueAt, focus.endsAt);
  advance(10 * MINUTE);
  engine.tick();
  assert.deepEqual(fired, ['q1']);
});

test('the 30-second check runs on its own', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const { service, engine, fired, advance } = setup();
  service.add({ title: 'A', size: 'small' });
  engine.start();
  advance(60 * MINUTE);
  t.mock.timers.tick(30000);
  engine.stop();
  assert.deepEqual(fired, ['q1']);
});

test('one alarm sound covers every waiting quest, then sounds again next interval', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { service, engine, fired, sounds, advance } = setup();
  service.add({ title: 'A', size: 'small' });
  service.add({ title: 'B', size: 'small' });
  advance(20 * MINUTE);
  service.add({ title: 'C', size: 'small' }); // due 20 minutes after A and B
  advance(40 * MINUTE);
  engine.tick();
  t.mock.timers.tick(20000);
  advance(20 * MINUTE);
  engine.tick();
  t.mock.timers.tick(20000);
  assert.deepEqual(fired, ['q1', 'q2', 'q3']); // all still shown
  assert.deepEqual(sounds, ['q1']);            // one noise
  advance(40 * MINUTE);
  engine.tick();
  t.mock.timers.tick(20000);
  assert.deepEqual(sounds, ['q1', 'q1']);
});

mock.reset();
