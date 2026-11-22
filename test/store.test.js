'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore, mergeDefaults } = require('../src/main/store');

const DEFAULTS = { version: 1, window: { x: null, y: null }, quests: [], settings: { sound: true } };

function tempFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'questpet-test-'));
  return path.join(dir, 'state', 'questpet.json');
}

test('starts from defaults when no file exists', () => {
  const store = createStore(tempFile(), DEFAULTS);
  assert.deepEqual(store.get(), DEFAULTS);
  assert.notEqual(store.get().window, DEFAULTS.window, 'defaults must be copied, not shared');
});

test('update writes to disk and survives a reload', () => {
  const file = tempFile();
  const store = createStore(file, DEFAULTS);
  store.update((s) => { s.window = { x: 10, y: 20 }; });
  const reloaded = createStore(file, DEFAULTS);
  assert.deepEqual(reloaded.get().window, { x: 10, y: 20 });
});

test('atomic write leaves no temp files behind', () => {
  const file = tempFile();
  const store = createStore(file, DEFAULTS);
  for (let i = 0; i < 20; i++) store.update((s) => { s.quests.push(i); });
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['questpet.json']);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).quests.length, 20);
});

test('corrupt file is moved aside, not overwritten', () => {
  const file = tempFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{ not json');
  const store = createStore(file, DEFAULTS);
  assert.deepEqual(store.get(), DEFAULTS);
  const aside = fs.readdirSync(path.dirname(file)).find((n) => n.includes('.corrupt-'));
  assert.ok(aside, 'expected a .corrupt- backup');
  assert.equal(fs.readFileSync(path.join(path.dirname(file), aside), 'utf8'), '{ not json');
});

test('mergeDefaults fills new keys but keeps saved values', () => {
  const merged = mergeDefaults(DEFAULTS, { window: { x: 5 }, quests: [1], extra: true });
  assert.deepEqual(merged, {
    version: 1, window: { x: 5, y: null }, quests: [1], settings: { sound: true }, extra: true,
  });
});
