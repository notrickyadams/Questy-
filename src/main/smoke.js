'use strict';
// Scripted end-to-end check of the widget, run with `npm run smoke`.
// Uses real input events in the window and writes screenshots + results.

const fs = require('fs');
const path = require('path');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeout = 5000) {
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > timeout) throw new Error('timed out waiting');
    await wait(50);
  }
}

async function run({
  app, ctl, tray, store, openSettings, quests, reminders, notifier, handleAction, exporter, exportNow,
  sprites, loginItem,
}) {
  const startupAtLaunch = loginItem.get();
  quests.setLootRng(() => 0.99); // no random loot until the loot check forces a drop
  const out = process.env.QUESTPET_SMOKE_OUT || path.join(app.getPath('temp'), 'questpet-smoke');
  fs.mkdirSync(out, { recursive: true });
  const { win } = ctl;
  const wc = win.webContents;
  const results = [];
  const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail });
  const js = (code) => wc.executeJavaScript(code);
  const shot = async (name) => fs.writeFileSync(path.join(out, name), (await win.capturePage()).toPNG());
  const mode = () => js("document.getElementById('root').dataset.mode");
  const size = () => { const b = win.getBounds(); return `${b.width}x${b.height}`; };

  async function clickSprite() {
    const before = await mode();
    const r = await js("(() => { const b = document.getElementById('sprite').getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; })()");
    wc.sendInputEvent({ type: 'mouseMove', x: r.x, y: r.y });
    wc.sendInputEvent({ type: 'mouseDown', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    wc.sendInputEvent({ type: 'mouseUp', x: r.x, y: r.y, button: 'left', clickCount: 1 });
    // Wait for the open/close to finish (slower on a cold first launch), then settle.
    const target = before === 'expanded' ? 'collapsed' : 'expanded';
    const t0 = Date.now();
    while (Date.now() - t0 < 3000 && (await mode()) !== target) await wait(50);
    await wait(400);
  }

  async function pressEscape() {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' });
    await wait(700);
  }

  try {
    const savedAtLaunch = { ...store.get().window };
    await waitFor(() => win.isVisible());
    await wait(800);
    const start = win.getBounds();
    check('starts collapsed at 96x96', size() === '96x96', start);
    if (Number.isFinite(savedAtLaunch.x)) {
      check('reopens at the saved position', start.x === savedAtLaunch.x && start.y === savedAtLaunch.y,
        { saved: savedAtLaunch, actual: start });
    }
    check('window is always on top', win.isAlwaysOnTop());
    check('tray icon exists', tray && !tray.isDestroyed());
    check('font loaded', await js("document.fonts.check('8px PressStart')"));
    await shot('1-collapsed.png');

    await clickSprite();
    check('click expands to 360x520', size() === '360x520' && (await mode()) === 'expanded', win.getBounds());
    await shot('2-expanded.png');

    await pressEscape();
    const afterEsc = win.getBounds();
    check('Esc collapses to the same spot', (await mode()) === 'collapsed'
      && afterEsc.x === start.x && afterEsc.y === start.y && size() === '96x96', afterEsc);

    await clickSprite();
    await clickSprite();
    check('clicking the sprite again collapses', (await mode()) === 'collapsed' && size() === '96x96');

    await clickSprite();
    // Windows may ignore a programmatic focus change from a background app,
    // so emit the window's blur event directly; this runs the app's own path.
    win.emit('blur');
    await wait(700);
    check('losing focus collapses', (await mode()) === 'collapsed' && size() === '96x96');

    openSettings();
    await wait(700);
    check('tray Settings opens the settings view', (await mode()) === 'expanded'
      && await js("!document.getElementById('view-settings').hidden"));
    await shot('3-settings.png');
    await pressEscape();

    // ----- Quests -----
    const onDisk = () => JSON.parse(fs.readFileSync(store.file, 'utf8'));
    const domCount = () => js("document.querySelectorAll('#quest-list .quest').length");
    const questsAtLaunch = store.get().quests.length;

    await clickSprite();
    check('quests from disk are shown on launch', (await domCount()) === questsAtLaunch,
      { disk: questsAtLaunch, shown: await domCount() });
    check('title input is focused on open', await js("document.activeElement.id === 'add-title'"));

    await wc.insertText('Smoke quest');
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Enter' });
    wc.sendInputEvent({ type: 'char', keyCode: '\r' });
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Enter' });
    await wait(400);
    const added = onDisk().quests.find((q) => q.title === 'Smoke quest');
    check('Enter adds a quest and saves it', added && (await domCount()) === questsAtLaunch + 1, added);
    check('input clears after adding', (await js("document.getElementById('add-title').value")) === '');

    await js("document.getElementById('add-title').value = '   '; document.getElementById('add-form').requestSubmit()");
    await wait(200);
    check('blank title is rejected with a message', (await js("!document.getElementById('add-error').hidden"))
      && onDisk().quests.length === questsAtLaunch + 1);

    const clickAction = (cls) => js(`document.querySelector('.quest[data-id="${added.id}"] .btn.${cls}').click()`);
    await clickAction('start');
    await wait(300);
    check('Start marks the quest in progress', onDisk().quests.find((q) => q.id === added.id).status === 'started');
    const f = onDisk().focus;
    check('Start begins a 25-minute focus session', f && f.questId === added.id
      && f.endsAt - f.startedAt === 25 * 60000, f);
    check('focus timer shows on the card and the pet', await js(`(() => {
      const t = document.querySelector('.quest[data-id="${added.id}"] .focus-time');
      const b = document.getElementById('focus-badge');
      return !!t && /^2[45]:\\d\\d$/.test(t.textContent) && !b.hidden && b.textContent === t.textContent
        && !!document.querySelector('.quest[data-id="${added.id}"] .btn.stop');
    })()`));
    await shot('4-quests.png');

    const xpBefore = onDisk().progress.totalXp;
    const levelBefore = require('../shared/xp').levelFromXp(xpBefore).level;
    await clickAction('done');
    await wait(300);
    check('Complete moves it to history', !onDisk().quests.some((q) => q.id === added.id)
      && onDisk().history.some((q) => q.id === added.id));

    // ----- XP, level-up, effects -----
    const entry = onDisk().history.find((q) => q.id === added.id);
    const { computeReward } = require('../shared/xp');
    const expected = computeReward({ size: 'medium' }, { streak: entry.streak, combo: entry.combo, focus: true }).xp;
    check('completion awards XP with the focus bonus and saves it', entry.focusBonus && entry.xpEarned === expected
      && entry.xpEarned > 25 && onDisk().progress.totalXp === xpBefore + expected,
    { entry, total: onDisk().progress.totalXp });
    check('focus session ends on completion', onDisk().focus === null
      && await js("document.getElementById('focus-badge').hidden"));
    check('bonus breakdown floats up', await js("[...document.querySelectorAll('.float-text.bonus')].some((e) => e.textContent === 'FOCUS +25%')")
      || (await wait(200), await js("[...document.querySelectorAll('.float-text.bonus')].some((e) => e.textContent === 'FOCUS +25%')")));
    check('sound plays without a click first', (await js('window.Sfx.ctx && window.Sfx.ctx.state')) === 'running');
    check('+XP text appears', await js("!!document.querySelector('.float-text')"));
    const after = require('../shared/xp').levelFromXp(xpBefore + expected);
    if (after.level > levelBefore) {
      await wait(900);
      check('level-up banner shows', await js("!!document.querySelector('.banner')"));
      await shot('5-levelup.png');
      await wait(2600);
    } else {
      await wait(1500); // +XP text lasts 1.1 s
    }
    check('header shows the new level and XP', (await js("document.getElementById('level').textContent")) === String(after.level)
      && (await js("document.getElementById('xptext').textContent")) === `${after.intoLevel}/${after.needed} XP`);
    check('effects clean up afterwards', await js("!document.querySelector('.float-text, .banner, .flash')"));

    await js("document.getElementById('add-title').value = 'Delete me'; document.getElementById('add-form').requestSubmit()");
    await wait(300);
    const doomed = onDisk().quests.find((q) => q.title === 'Delete me');
    const del = () => js(`document.querySelector('.quest[data-id="${doomed.id}"] .btn.del').click()`);
    await del();
    await wait(200);
    check('first Delete click only asks to confirm', onDisk().quests.some((q) => q.id === doomed.id));
    await del();
    await wait(300);
    check('second Delete click removes it', !onDisk().quests.some((q) => q.id === doomed.id));
    await pressEscape();

    const target = { x: start.x - 50, y: start.y - 50 };
    ctl.moveCollapsedTo(target);
    const saved = JSON.parse(fs.readFileSync(store.file, 'utf8')).window;
    check('position is saved to disk', saved.x === target.x && saved.y === target.y, saved);
    ctl.moveCollapsedTo(start);

    // ----- Reminders -----
    const toastEvents = [];
    notifier.onEvent((e) => toastEvents.push(e));
    const r1 = quests.add({ title: 'Overdue one', size: 'small' }).quest;
    const r2 = quests.add({ title: 'Overdue two', size: 'boss' }).quest;
    store.update((s) => {
      s.quests.find((q) => q.id === r1.id).reminderDueAt = Date.now() - 120000;
      s.quests.find((q) => q.id === r2.id).reminderDueAt = Date.now() - 60000;
    });
    await js('window.QuestBoard.load()');
    const bubbleText = () => js("document.getElementById('bubble').hidden ? '' : document.getElementById('bubble-text').textContent");

    await js("window.__alarms = 0; { const play = window.Sfx.play.bind(window.Sfx); window.Sfx.play = (n) => { if (n === 'reminder') window.__alarms++; return play(n); }; } 0");
    reminders.start();
    await wait(700);
    check('overdue reminder pops the pet out with a speech bubble', size() === '300x96'
      && (await mode()) === 'alert' && (await bubbleText()) === "Quest 'Overdue one' is waiting!",
    { size: size(), mode: await mode(), text: await bubbleText() });
    check('pet does its excited shake', await js('!!(window.pet.anim)'));
    await shot('6-reminder.png');
    const d1 = onDisk().quests.find((q) => q.id === r1.id);
    check('next reminder saved an hour out', Math.abs(d1.reminderDueAt - (Date.now() + 3600000)) < 10000
      && d1.reminderCount === 1, d1);
    check('second overdue reminder waits its turn', (await bubbleText()).includes('Overdue one'));
    await wait(4200);
    check('second overdue reminder fires ~4 s later', (await bubbleText()).includes('Overdue two'));
    check('two reminders make only one alarm noise', (await js('window.__alarms')) === 1, await js('window.__alarms'));
    check('Windows notification was shown', toastEvents.some((e) => e.type === 'show' && e.questId === r1.id), toastEvents);

    // Notification buttons: the same handler Windows reaches through the questpet:// link.
    handleAction(`questpet://snooze?id=${r2.id}`);
    await wait(300);
    const d2 = onDisk().quests.find((q) => q.id === r2.id);
    check('Snooze 15 min moves the reminder', Math.abs(d2.reminderDueAt - (Date.now() + 15 * 60000)) < 10000, d2);
    handleAction(`questpet://start?id=${r1.id}`);
    await wait(300);
    check('Start button starts the quest', onDisk().quests.find((q) => q.id === r1.id).status === 'started');
    const xpBeforeToast = onDisk().progress.totalXp;
    handleAction(`questpet://complete?id=${r1.id}`);
    await wait(1600);
    check('Complete button completes it and awards XP', onDisk().history.some((q) => q.id === r1.id)
      && onDisk().progress.totalXp === xpBeforeToast + onDisk().history.find((q) => q.id === r1.id).xpEarned
      && onDisk().history.find((q) => q.id === r1.id).xpEarned >= 10
      && (await domCount()) === onDisk().quests.length);
    handleAction('questpet://delete?id=x');
    check('unknown notification links are ignored', onDisk().quests.length === 1);

    // Clicking the bubble opens the board.
    if ((await mode()) === 'alert') {
      const b = await js("(() => { const r = document.getElementById('bubble').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()");
      wc.sendInputEvent({ type: 'mouseMove', x: b.x, y: b.y });
      wc.sendInputEvent({ type: 'mouseDown', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      wc.sendInputEvent({ type: 'mouseUp', x: b.x, y: b.y, button: 'left', clickCount: 1 });
      await wait(700);
      check('clicking the bubble opens the board', (await mode()) === 'expanded' && size() === '360x520');
      await pressEscape();
    } else {
      check('clicking the bubble opens the board', false, { mode: await mode() });
    }

    // Deleting cancels the reminder.
    store.update((s) => { s.quests.find((q) => q.id === r2.id).reminderDueAt = Date.now() - 1000; });
    quests.remove(r2.id);
    toastEvents.length = 0;
    reminders.tick();
    await wait(500);
    check('deleted quest never reminds', toastEvents.length === 0 && (await mode()) === 'collapsed');
    reminders.stop();

    // ----- Obsidian -----
    const os = require('os');
    const { dayOf } = require('./obsidian');
    const vault = fs.mkdtempSync(path.join(os.tmpdir(), 'qp-vault-'));
    fs.mkdirSync(path.join(vault, '.obsidian'));
    const qdir = () => path.join(vault, 'QuestPet', 'Quests');
    const today = dayOf(Date.now());
    const daily = () => fs.readFileSync(path.join(vault, 'QuestPet', 'Daily', `${today}.md`), 'utf8');

    const waiting = exporter.status();
    check('completions wait while no vault is chosen', waiting.state === 'unset' && waiting.pending >= 2, waiting);
    exporter.setVault(vault);
    exportNow();
    check('choosing a vault exports the waiting quests', fs.readdirSync(qdir()).length === onDisk().history.length
      && exporter.status().pending === 0, { files: fs.readdirSync(qdir()), status: exporter.status() });

    const addAndComplete = async (title) => {
      await js(`document.getElementById('add-title').value = ${JSON.stringify(title)}; document.getElementById('add-form').requestSubmit()`);
      await wait(300);
      const q = onDisk().quests.find((x) => x.title === title);
      await js(`document.querySelector('.quest[data-id="${q.id}"] .btn.done').click()`);
      await wait(800);
      return q;
    };

    await clickSprite();
    await addAndComplete('Obsidian quest');
    const note = path.join(qdir(), `${today} Obsidian quest.md`);
    check('completing a quest writes its note', fs.existsSync(note)
      && /title: "Obsidian quest"[\s\S]*tags: \[quest\]/.test(fs.readFileSync(note, 'utf8')));
    check('daily note gets a checked line', /- \[x\] Obsidian quest \(Medium, \+\d+ XP\) completed \d\d:\d\d/.test(daily()));
    const hof = path.join(vault, 'QuestPet', 'Hall of Fame.md');
    check('Hall of Fame is written with Dataview and fallback', fs.existsSync(hof)
      && /```dataview/.test(fs.readFileSync(hof, 'utf8')) && /\[\[QuestPet\/Quests\/.* Obsidian quest/.test(fs.readFileSync(hof, 'utf8')));

    // Vault disappears (e.g. drive unplugged).
    const gone = `${vault}-away`;
    fs.renameSync(vault, gone);
    await addAndComplete('Offline quest');
    check('missing vault: completion kept and footer warns',
      (await js("document.getElementById('footer-obsidian').hidden")) === false
      && (await js("document.getElementById('footer-obsidian').textContent")) === 'OBSIDIAN: 1 WAITING'
      && onDisk().history.some((q) => q.title === 'Offline quest' && !q.exported));
    await js("document.getElementById('footer-obsidian').click()");
    await wait(300);
    await shot('7-settings-error.png');

    fs.renameSync(gone, vault);
    await js("document.getElementById('obs-export').click()");
    await wait(500);
    check('export resumes when the vault is back', fs.existsSync(path.join(qdir(), `${today} Offline quest.md`))
      && (await js("document.getElementById('footer-obsidian').hidden")) === true
      && (await js("document.getElementById('obs-status').textContent")) === 'Up to date.');
    await shot('8-settings-ok.png');
    await pressEscape();

    // ----- Stage 6: streak, combo, loot, wardrobe -----
    check('streak counts today', onDisk().progress.streak === 1, onDisk().progress);
    check('quick completions build a combo', onDisk().progress.combo >= 2, onDisk().progress);

    quests.setLootRng(() => 0); // force a drop
    await clickSprite();
    await addAndComplete('Lucky quest');
    const lootEntry = onDisk().inventory;
    check('loot drops and is saved', lootEntry.length === 1 && lootEntry[0] === 'hat-party', lootEntry);
    await wait(400);
    check('loot banner shows', await js("[...document.querySelectorAll('.banner-title')].some((e) => e.textContent === 'LOOT DROP!')"));
    await shot('9-loot.png');
    quests.setLootRng(() => 0.99);
    await wait(2600);

    await js("window.QuestPetApp.showView('settings')");
    await wait(400);
    check('wardrobe lists the new item', await js("!!document.querySelector('#wardrobe [data-item=\"hat-party\"]')")
      && (await js("document.getElementById('loot-count').textContent")) === '1/13 FOUND');
    await js("document.querySelector('#wardrobe [data-item=\"hat-party\"]').click()");
    await wait(300);
    check('equipping saves and dresses the pet', onDisk().equipped.hat === 'hat-party'
      && (await js('window.pet.look.hat')) === 'hat-party');

    store.update((st) => { st.inventory.push('bg-grid'); });
    await js('window.SettingsView.load()');
    await wait(300);
    await js("document.querySelector('#wardrobe [data-item=\"bg-grid\"]').click()");
    await wait(300);
    check('background applies behind the quest list', onDisk().equipped.background === 'bg-grid'
      && await js("document.getElementById('view-quests').classList.contains('bg-grid')"));
    await js("(() => { const v = document.getElementById('view-settings'); v.scrollTop = v.scrollHeight; })()");
    await wait(300);
    await shot('10-wardrobe.png');

    // ----- Settings -----
    const setInput = (id, value) => js(`(() => { const el = document.getElementById('${id}');
      if (el.type === 'checkbox') el.checked = ${JSON.stringify(value)}; else el.value = ${JSON.stringify(value)};
      el.dispatchEvent(new Event('change')); })()`);
    await setInput('set-interval', '30');
    await setInput('set-repeat', false);
    await setInput('set-volume', '25');
    await wait(400);
    let st = onDisk().settings;
    check('reminder and volume settings save', st.reminderIntervalMin === 30 && st.repeatReminders === false
      && st.volume === 0.25, st);
    await setInput('set-interval', '5000');
    await wait(300);
    check('interval is capped at 24 hours', onDisk().settings.reminderIntervalMin === 1440
      && (await js("document.getElementById('set-interval').value")) === String(onDisk().settings.reminderIntervalMin));
    await setInput('set-sound', false);
    await wait(300);
    check('sound can be turned off', onDisk().settings.soundEnabled === false && (await js('window.Sfx.enabled')) === false);
    await setInput('set-sound', true);
    await setInput('set-interval', '60');
    await setInput('set-repeat', true);
    await wait(300);

    await setInput('set-startup', true);
    await wait(400);
    check('launch at startup turns on', loginItem.get() === true);
    await setInput('set-startup', false);
    await wait(400);
    check('launch at startup turns off', loginItem.get() === false);

    sprites.ensureFolder();
    await js('window.SettingsView.load()');
    await wait(400);
    check('sprite folder ships an example sheet', await js("[...document.getElementById('set-sprite').options].some((o) => o.value === 'example-blob.png')"));
    await setInput('set-sprite', 'example-blob.png');
    await wait(600);
    check('custom sprite sheet is used', onDisk().settings.sprite === 'example-blob.png' && await js('!!window.pet.custom'));
    await shot('11-custom-sprite.png');
    await setInput('set-sprite', 'builtin');
    await wait(400);
    check('built-in pet comes back', onDisk().settings.sprite === 'builtin' && await js('window.pet.custom === null'));
    await js("document.getElementById('view-settings').scrollTop = document.getElementById('rem-heading').offsetTop - 16");
    await wait(300);
    await shot('12-settings.png');

    // ----- Moods and focus end -----
    await js("window.QuestPetApp.showView('quests')");
    const old = quests.add({ title: 'Ancient quest', size: 'small' }).quest;
    store.update((x) => { x.quests.find((q) => q.id === old.id).createdAt = Date.now() - 4 * 3600000; });
    await js('window.QuestBoard.load()');
    await wait(300);
    check('pet gets sleepy when a quest waits over 3 hours', (await js('window.pet.mood')) === 'sleepy');
    await shot('13-sleepy.png');
    quests.remove(old.id);
    await js('window.QuestBoard.load()');
    await wait(300);
    check('pet wakes up when the old quest is gone', (await js('window.pet.mood')) === 'idle');

    const fq = quests.add({ title: 'Short focus', size: 'small' }).quest;
    quests.start(fq.id);
    store.update((x) => { x.focus.endsAt = Date.now() + 1200; });
    await js('window.QuestBoard.load()');
    await pressEscape();
    await wait(2500);
    check('focus end says so in a bubble', ((await js("document.getElementById('bubble-text').textContent")) || '').startsWith('Focus done!')
      && await js("document.getElementById('focus-badge').hidden"));
    await shot('14-focus-done.png');
    quests.remove(fq.id);

    // Reset (the confirm dialog is a native box, so call the service directly).
    const reset = quests.resetProgress();
    check('reset clears XP, streak and loot but keeps quests and history', reset.ok
      && onDisk().progress.totalXp === 0 && onDisk().inventory.length === 0
      && onDisk().history.length > 0 && onDisk().equipped.hat === null);
  } catch (err) {
    check('smoke run finished', false, String(err && err.stack));
  } finally {
    try { loginItem.set(startupAtLaunch); } catch { /* best effort */ }
  }

  fs.writeFileSync(path.join(out, 'smoke-results.json'), JSON.stringify(results, null, 2));
  for (const r of results) {
    const tag = r.skipped ? 'SKIP' : r.ok ? 'PASS' : 'FAIL';
    const note = r.skipped ? `  (${r.skipped})` : r.ok ? '' : `  ${JSON.stringify(r.detail)}`;
    console.log(`${tag}  ${r.name}${note}`);
  }
  console.log(`screenshots: ${out}`);
  app.exit(results.every((r) => r.ok) ? 0 : 1);
}

module.exports = { run };
