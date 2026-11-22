'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStore } = require('../src/main/store');
const { createQuestService } = require('../src/main/questService');
const { createExporter, dayOf } = require('../src/main/obsidian');

const DEFAULTS = {
  quests: [], history: [], progress: { totalXp: 0, streak: 0 },
  settings: { reminderIntervalMin: 60, repeatReminders: true, obsidianVault: null, obsidianSubfolder: 'QuestPet' },
};
const quiet = { warn() {} };

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'questpet-o-'));
  const vault = path.join(root, 'Vault');
  fs.mkdirSync(vault);
  const clock = { t: new Date(2026, 10, 22, 14, 0, 0).getTime() };
  const store = createStore(path.join(root, 'state', 'questpet.json'), DEFAULTS);
  let n = 0;
  const service = createQuestService(store, { now: () => clock.t, newId: () => `id${++n}abcdef`, lootRng: () => 0.99 });
  const exporter = createExporter({ store, now: () => clock.t, log: quiet });
  const finish = (title, size = 'medium', minutes = 102) => {
    const { quest } = service.add({ title, size });
    clock.t += minutes * 60000;
    return service.complete(quest.id).completed;
  };
  const qp = (...p) => path.join(vault, 'QuestPet', ...p);
  return { root, vault, store, service, exporter, finish, clock, qp };
}

test('writes a quest note with the expected frontmatter and body', () => {
  const { exporter, finish, vault, qp } = setup();
  const q = finish('Write the report');
  exporter.setVault(vault);
  const file = qp('Quests', `${dayOf(q.completedAt)} Write the report.md`);
  const text = fs.readFileSync(file, 'utf8');
  assert.match(text, /^---\ntitle: "Write the report"\nsize: Medium\nxp_earned: 25\n/);
  assert.match(text, /\ncreated: 2026-11-22T14:00:00\n/);
  assert.match(text, /\ncompleted: 2026-11-22T15:42:00\n/);
  assert.match(text, /\nduration_minutes: 102\n/);
  assert.match(text, /\nstreak: 1\nlevel_at_completion: 1\ntags: \[quest\]\n/);
  assert.match(text, /\n---\n\n# Write the report\n/);
});

test('titles with quotes and colons stay valid YAML', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('Say "hi": now');
  exporter.setVault(vault);
  assert.deepEqual(fs.readdirSync(qp('Quests')), ['2026-11-22 Say -hi-- now.md']);
  const text = fs.readFileSync(qp('Quests', '2026-11-22 Say -hi-- now.md'), 'utf8');
  assert.match(text, /title: "Say \\"hi\\": now"/);
});

test('appends one line per quest to the daily note', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('First', 'small', 10);
  finish('Second', 'boss', 30);
  exporter.setVault(vault);
  const daily = fs.readFileSync(qp('Daily', '2026-11-22.md'), 'utf8');
  const lines = daily.trim().split('\n');
  assert.equal(lines[0], '# 2026-11-22');
  assert.match(lines[2], /^- \[x\] First \(Small, \+10 XP\) completed 14:10 \^qp-/);
  assert.match(lines[3], /^- \[x\] Second \(Boss, \+66 XP\) completed 14:40 \^qp-/); // combo x2
});

test('duplicate titles on the same day get (2)', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('Stretch', 'small', 5);
  finish('Stretch', 'small', 5);
  exporter.setVault(vault);
  const files = fs.readdirSync(qp('Quests')).sort();
  assert.deepEqual(files, ['2026-11-22 Stretch (2).md', '2026-11-22 Stretch.md']);
});

test('illegal characters in titles become safe file names', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('Fix C:\\temp/<log>?');
  exporter.setVault(vault);
  assert.deepEqual(fs.readdirSync(qp('Quests')), ['2026-11-22 Fix C--temp--log--.md']);
});

test('Hall of Fame has Dataview queries and a plain fallback', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('Slay dragon', 'boss', 90);
  exporter.setVault(vault);
  const hof = fs.readFileSync(qp('Hall of Fame.md'), 'utf8');
  assert.match(hof, /```dataview\nTABLE size AS "Size"/);
  assert.match(hof, /FROM "QuestPet\/Quests"/);
  assert.match(hof, /GROUP BY dateformat\(completed, "yyyy-MM-dd"\)/);
  assert.match(hof, /WHERE size = "Boss"/);
  assert.match(hof, /- Total XP: 60/);
  assert.match(hof, /\| 2026-11-22 \| 1 \| 60 \|/);
  assert.match(hof, /\[\[QuestPet\/Quests\/2026-11-22 Slay dragon\\\|Slay dragon\]\]/);
});

test('without a vault, completions wait; choosing one exports them all', () => {
  const { exporter, finish, vault, qp } = setup();
  finish('A'); finish('B');
  assert.equal(exporter.flush().state, 'unset');
  assert.equal(exporter.status().pending, 2);
  assert.equal(exporter.setVault(vault).state, 'ok');
  assert.equal(fs.readdirSync(qp('Quests')).length, 2);
  assert.equal(exporter.status().pending, 0);
});

test('missing vault: friendly error, nothing lost, exported once it is back', () => {
  const { exporter, finish, root, qp } = setup();
  const gone = path.join(root, 'Unplugged');
  finish('Keep me');
  const st = exporter.setVault(gone);
  assert.equal(st.state, 'error');
  assert.match(st.message, /Vault folder not found/);
  assert.equal(st.pending, 1);
  assert.equal(fs.existsSync(gone), false, 'must not create the vault itself');
  fs.mkdirSync(gone);
  assert.equal(exporter.flush().state, 'ok');
  assert.equal(fs.readdirSync(path.join(gone, 'QuestPet', 'Quests')).length, 1);
});

test('a locked daily note is retried later without duplicating anything', () => {
  const { exporter, finish, vault, qp, store } = setup();
  exporter.setVault(vault);
  const dailyFile = qp('Daily', '2026-11-22.md');
  fs.mkdirSync(path.dirname(dailyFile), { recursive: true });
  fs.writeFileSync(dailyFile, '# 2026-11-22\n\nmy own notes');
  fs.chmodSync(dailyFile, 0o444); // read-only
  try {
    finish('Locked');
    const st = exporter.flush();
    assert.equal(st.state, 'error');
    assert.equal(st.pending, 1);
    assert.ok(store.get().history[0].notePath, 'note step is recorded as done');
  } finally {
    fs.chmodSync(dailyFile, 0o666);
  }
  assert.equal(exporter.flush().state, 'ok');
  exporter.flush();
  assert.equal(fs.readdirSync(qp('Quests')).length, 1, 'note written once');
  const daily = fs.readFileSync(dailyFile, 'utf8');
  assert.match(daily, /my own notes\n- \[x\] Locked/);
  assert.equal(daily.match(/Locked/g).length, 1, 'daily line written once');
});

test('a note left behind by a crash is reused, not duplicated', () => {
  const { exporter, finish, vault, qp, store } = setup();
  finish('Crashy');
  exporter.setVault(vault);
  // Simulate a crash after the note was written but before it was recorded.
  store.update((s) => { Object.assign(s.history[0], { notePath: undefined, dailyWritten: false, exported: false }); });
  exporter.flush();
  assert.equal(fs.readdirSync(qp('Quests')).length, 1);
  assert.equal(fs.readFileSync(qp('Daily', '2026-11-22.md'), 'utf8').match(/Crashy/g).length, 1);
});

test('subfolder name is sanitized and used in the Dataview queries', () => {
  const { exporter, finish, vault } = setup();
  finish('X');
  exporter.setVault(vault);
  exporter.setSubfolder('My/Quests?');
  finish('Y');
  exporter.flush();
  const base = path.join(vault, 'My-Quests-');
  assert.equal(fs.existsSync(path.join(base, 'Quests')), true);
  assert.match(fs.readFileSync(path.join(base, 'Hall of Fame.md'), 'utf8'), /FROM "My-Quests-\/Quests"/);
});
