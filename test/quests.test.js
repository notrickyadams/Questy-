'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { validateQuestInput, cleanTitle, formatAge, SIZES } = require('../src/shared/quests');
const { createStore } = require('../src/main/store');
const { createQuestService } = require('../src/main/questService');

const DEFAULTS = { quests: [], history: [], progress: { totalXp: 0, streak: 0 } };

function setup() {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'questpet-q-')), 'questpet.json');
  let clock = 1_000_000;
  let n = 0;
  const service = createQuestService(createStore(file, DEFAULTS), {
    now: () => clock,
    newId: () => `q${++n}`,
    lootRng: () => 0.99, // no loot unless a test asks for it
  });
  return { file, service, tick: (ms) => { clock += ms; } };
}

test('sizes match the XP spec', () => {
  assert.equal(SIZES.small.xp, 10);
  assert.equal(SIZES.medium.xp, 25);
  assert.equal(SIZES.boss.xp, 60);
});

test('titles are trimmed and whitespace is collapsed', () => {
  assert.equal(cleanTitle('  Write\t\nthe   report  '), 'Write the report');
});

test('rejects empty, too long, and unknown sizes', () => {
  assert.equal(validateQuestInput({ title: '   ', size: 'small' }).ok, false);
  assert.equal(validateQuestInput({ title: 'x'.repeat(121), size: 'small' }).ok, false);
  assert.equal(validateQuestInput({ title: 'ok', size: 'huge' }).ok, false);
  assert.equal(validateQuestInput({ title: 'ok', size: 'toString' }).ok, false);
  assert.equal(validateQuestInput({ title: 'x'.repeat(120), size: 'boss' }).ok, true);
});

test('formatAge buckets', () => {
  assert.equal(formatAge(0), 'just now');
  assert.equal(formatAge(-5000), 'just now');
  assert.equal(formatAge(12 * 60_000), '12m ago');
  assert.equal(formatAge(3 * 3_600_000 + 59 * 60_000), '3h ago');
  assert.equal(formatAge(50 * 3_600_000), '2d ago');
});

test('add stores the quest and lists newest first', () => {
  const { service, tick } = setup();
  service.add({ title: 'First', size: 'small' });
  tick(1000);
  const res = service.add({ title: 'Second', size: 'boss' });
  assert.equal(res.ok, true);
  assert.deepEqual(res.quests.map((q) => q.title), ['Second', 'First']);
  assert.equal(res.quest.status, 'open');
});

test('invalid add changes nothing', () => {
  const { service } = setup();
  assert.equal(service.add({ title: '', size: 'small' }).ok, false);
  assert.equal(service.list().length, 0);
});

test('start marks the quest started and keeps the first start time', () => {
  const { service, tick } = setup();
  const { quest } = service.add({ title: 'Focus', size: 'medium' });
  tick(5000);
  const first = service.start(quest.id).quest.startedAt;
  tick(5000);
  const again = service.start(quest.id).quest;
  assert.equal(again.status, 'started');
  assert.equal(again.startedAt, first);
});

test('complete moves the quest to history with a timestamp', () => {
  const { service, tick, file } = setup();
  const { quest } = service.add({ title: 'Ship it', size: 'boss' });
  tick(60_000);
  const res = service.complete(quest.id);
  assert.equal(res.ok, true);
  assert.equal(res.quests.length, 0);
  assert.equal(res.completed.completedAt - res.completed.createdAt, 60_000);
  const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(disk.history.length, 1);
  assert.equal(disk.history[0].status, 'done');
});

test('complete awards XP, saves it, and records it on the history entry', () => {
  const { service, file } = setup();
  const { quest } = service.add({ title: 'Boss fight', size: 'boss' });
  const res = service.complete(quest.id);
  assert.equal(res.reward.xp, 60);
  assert.equal(res.progress.before.totalXp, 0);
  assert.equal(res.progress.after.totalXp, 60);
  assert.equal(res.leveledUp, false);
  const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(disk.progress.totalXp, 60);
  assert.equal(disk.history[0].xpEarned, 60);
  assert.equal(disk.history[0].levelAtCompletion, 1);
});

test('crossing a threshold reports a level-up', () => {
  const { service } = setup();
  const a = service.add({ title: 'One', size: 'boss' }).quest;
  const b = service.add({ title: 'Two', size: 'boss' }).quest;
  assert.equal(service.complete(a.id).leveledUp, false); // 60 XP
  const res = service.complete(b.id);                     // combo x2: 66 XP -> 126 total, level 2
  assert.equal(res.reward.xp, 66);
  assert.equal(res.leveledUp, true);
  assert.equal(res.progress.after.level, 2);
  assert.equal(res.progress.after.intoLevel, 26);
  assert.equal(service.progress().level, 2);
});

test('combo: quests within 30 minutes earn more; a long gap resets it', () => {
  const { service, tick } = setup();
  const ids = ['a', 'b', 'c', 'd'].map((t) => service.add({ title: t, size: 'medium' }).quest.id);
  assert.equal(service.complete(ids[0]).reward.xp, 25);
  tick(20 * 60000);
  assert.equal(service.complete(ids[1]).combo, 2);
  tick(29 * 60000);
  const third = service.complete(ids[2]);
  assert.equal(third.combo, 3);
  assert.equal(third.reward.xp, 30); // +20%
  tick(31 * 60000);
  assert.equal(service.complete(ids[3]).combo, 1);
});

test('streak: completing on consecutive days builds it and boosts XP', () => {
  const { service, tick } = setup();
  const day = 24 * 3600000;
  service.complete(service.add({ title: 'd1', size: 'boss' }).quest.id);
  assert.equal(service.progress().streak, 1);
  tick(day);
  const r2 = service.complete(service.add({ title: 'd2', size: 'boss' }).quest.id);
  assert.equal(r2.progress.after.streak, 2);
  assert.equal(r2.reward.xp, 66); // +10%
  tick(3 * day);
  assert.equal(service.progress().streak, 0, 'missed days break the streak');
  assert.equal(service.complete(service.add({ title: 'd5', size: 'boss' }).quest.id).progress.after.streak, 1);
});

test('focus: Start runs 25 minutes; finishing inside it gives +25%', () => {
  const { service, tick } = setup();
  const { quest } = service.add({ title: 'Deep work', size: 'medium' });
  const started = service.start(quest.id);
  assert.equal(started.focus.questId, quest.id);
  assert.equal(started.focus.endsAt - started.focus.startedAt, 25 * 60000);
  tick(24 * 60000);
  const res = service.complete(quest.id);
  assert.equal(res.reward.xp, 31); // 25 * 1.25
  assert.equal(res.completed.focusBonus, true);
  assert.equal(res.focus, null);
});

test('focus: finishing after the timer, or after stopping, gives no bonus', () => {
  const { service, tick } = setup();
  const a = service.add({ title: 'Late', size: 'medium' }).quest;
  service.start(a.id);
  tick(26 * 60000);
  assert.equal(service.focus(), null);
  assert.equal(service.complete(a.id).reward.bonuses.some((b) => b.kind === 'focus'), false);
  tick(60 * 60000);
  const b = service.add({ title: 'Quit', size: 'medium' }).quest;
  service.start(b.id);
  service.stopFocus();
  assert.equal(service.complete(b.id).reward.xp, 25);
});

test('focus: starting another quest moves the session; deleting ends it', () => {
  const { service } = setup();
  const a = service.add({ title: 'A', size: 'small' }).quest;
  const b = service.add({ title: 'B', size: 'small' }).quest;
  service.start(a.id);
  assert.equal(service.start(b.id).focus.questId, b.id);
  service.remove(b.id);
  assert.equal(service.focus(), null);
});

test('loot drops into the inventory and can be equipped', () => {
  const { service } = setup();
  service.setLootRng(() => 0);
  const res = service.complete(service.add({ title: 'Lucky', size: 'small' }).quest.id);
  assert.ok(res.loot, 'expected a drop');
  assert.deepEqual(service.cosmetics().inventory, [res.loot.id]);
  assert.equal(service.equip(res.loot.kind, res.loot.id).equipped[res.loot.kind], res.loot.id);
  assert.equal(service.equip('hat', 'hat-wizard').ok, false, 'not owned');
  assert.equal(service.equip('hat', 'skin-sea').ok, false, 'wrong slot');
  assert.equal(service.equip(res.loot.kind, null).equipped[res.loot.kind], null);
});

test('reset clears XP, streak and loot but keeps quests and history', () => {
  const { service } = setup();
  service.setLootRng(() => 0);
  service.complete(service.add({ title: 'Done', size: 'boss' }).quest.id);
  service.add({ title: 'Still to do', size: 'small' });
  const res = service.resetProgress();
  assert.equal(res.progress.totalXp, 0);
  assert.equal(res.progress.streak, 0);
  assert.deepEqual(res.inventory, []);
  assert.equal(service.list().length, 1);
});

test('delete removes the quest; unknown ids are reported', () => {
  const { service } = setup();
  const { quest } = service.add({ title: 'Oops', size: 'small' });
  assert.equal(service.remove(quest.id).ok, true);
  assert.equal(service.list().length, 0);
  assert.equal(service.remove(quest.id).ok, false);
  assert.equal(service.complete('nope').ok, false);
  assert.equal(service.start('nope').ok, false);
});

test('quests survive a reload from disk', () => {
  const { service, file } = setup();
  service.add({ title: 'Persist me', size: 'medium' });
  const reloaded = createQuestService(createStore(file, DEFAULTS));
  assert.deepEqual(reloaded.list().map((q) => q.title), ['Persist me']);
});
