'use strict';

const path = require('path');
const { app, powerMonitor } = require('electron');
const { createStore } = require('./store');
const { createPetWindow } = require('./window');
const { createTray } = require('./tray');
const { registerIpc } = require('./ipc');
const { createQuestService } = require('./questService');
const { createReminderEngine } = require('./reminders');
const { createNotifier } = require('./notifications');
const { PROTOCOL, findActionUrl, parseAction } = require('./protocol');
const { createExporter } = require('./obsidian');
const { createSpriteLibrary } = require('./sprites');
const { clampInterval, MINUTE } = require('../shared/schedule');

// Lets tests and smoke runs use a throwaway data folder. Must run before the
// single-instance lock, which is keyed on the userData folder.
if (process.env.QUESTPET_USER_DATA) app.setPath('userData', process.env.QUESTPET_USER_DATA);

const DEFAULT_STATE = {
  version: 1,
  window: { x: null, y: null },
  quests: [],     // active quests
  history: [],    // completed quests
  progress: { totalXp: 0, streak: 0, lastCompletionDay: null, lastCompletionAt: null, combo: 0 },
  focus: null,      // { questId, startedAt, endsAt } while a 25-minute focus session runs
  inventory: [],    // loot item ids
  equipped: { hat: null, skin: null, background: null },
  settings: {
    sprite: 'builtin',
    soundEnabled: true,
    volume: 0.6,
    reminderIntervalMin: 60,
    repeatReminders: true,
    obsidianVault: null,
    obsidianSubfolder: 'QuestPet',
  },
};

const EXPORT_RETRY_MS = 60 * 1000;

const isSmoke = process.argv.includes('--smoke');

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let ctl = null;
  let handleAction = null;
  let pendingUrl = findActionUrl(process.argv); // app started by a notification button

  // Notification buttons open questpet:// links. In development the link has
  // to start Electron with this project folder, so pass it explicitly.
  if (app.isPackaged) app.setAsDefaultProtocolClient(PROTOCOL);
  else app.setAsDefaultProtocolClient(PROTOCOL, process.execPath, [path.resolve(process.argv[1] || '.')]);

  app.on('second-instance', (_event, argv) => {
    const url = findActionUrl(argv);
    if (url && handleAction) { handleAction(url); return; }
    if (url) { pendingUrl = url; return; }
    console.log('[questpet] second instance blocked; showing existing widget');
    if (ctl) ctl.show();
  });

  app.whenReady().then(() => {
    // Windows ties toasts to this ID. In development there is no Start-menu
    // shortcut for a custom ID, so use Electron's own path instead.
    app.setAppUserModelId(app.isPackaged ? 'com.questpet.app' : process.execPath);

    const store = createStore(path.join(app.getPath('userData'), 'questpet.json'), DEFAULT_STATE);
    ctl = createPetWindow(store);
    const quests = createQuestService(store);
    const notifier = createNotifier();
    const send = (channel, payload) => ctl.win.webContents.send(channel, payload);

    const reminders = createReminderEngine({
      service: quests,
      // One alarm sound per reminder interval, not one per quest.
      soundEveryMs: () => clampInterval(store.get().settings.reminderIntervalMin) * MINUTE,
      fire(quest, { sound }) {
        ctl.show();
        send('pet:reminder', { id: quest.id, title: quest.title, sound });
        notifier.showReminder(quest);
      },
    });

    // Obsidian: export after each completion, and retry anything waiting once a minute.
    const exporter = createExporter({ store });
    const exportNow = (opts) => {
      const st = exporter.flush(opts);
      send('obsidian:status', st);
      return st;
    };
    const afterComplete = (res) => { if (res && res.ok) setImmediate(exportNow); return res; };
    setInterval(() => { if (exporter.status().pending) exportNow(); }, EXPORT_RETRY_MS);

    const sprites = createSpriteLibrary(path.join(app.getPath('userData'), 'sprites'));

    // Launch at Windows startup. In development, start Electron with this project.
    const loginArgs = app.isPackaged ? [] : [path.resolve(process.argv[1] || '.')];
    const loginItem = {
      get: () => app.getLoginItemSettings({ path: process.execPath, args: loginArgs }).openAtLogin,
      set: (on) => app.setLoginItemSettings({ openAtLogin: on, path: process.execPath, args: loginArgs }),
    };

    registerIpc({ ctl, quests, store, notifier, exporter, exportNow, afterComplete, sprites, loginItem });

    // Buttons on the notification (and clicking its body).
    const runAction = ({ op, id }) => {
      if (id) notifier.dismiss(id);
      if (op === 'open') {
        ctl.show();
        send('pet:open-board', { id });
      } else if (op === 'start') {
        const res = quests.start(id);
        if (res.ok) send('quests:changed', { quests: res.quests, focus: res.focus, startedId: id });
      } else if (op === 'snooze') {
        const res = quests.snooze(id);
        if (res.ok) send('quests:changed', { quests: res.quests, focus: res.focus });
      } else if (op === 'complete') {
        const res = afterComplete(quests.complete(id));
        if (res.ok) send('quests:completed', res);
      }
    };
    handleAction = (url) => {
      const action = parseAction(url);
      if (action) runAction(action);
      else console.warn('[questpet] ignored link', url);
    };

    const openSettings = () => {
      ctl.show();
      send('pet:open-settings');
    };
    const tray = createTray({ ctl, onSettings: openSettings, onQuit: () => app.quit() });

    ctl.win.webContents.once('did-finish-load', () => {
      if (pendingUrl) { handleAction(pendingUrl); pendingUrl = null; }
      exportNow(); // catch up on anything completed while the vault was unavailable
      // Check right away after sleep or unlock instead of waiting for the next 30s tick.
      powerMonitor.on('resume', () => reminders.tick());
      powerMonitor.on('unlock-screen', () => reminders.tick());
      if (isSmoke) {
        require('./smoke').run({
          app, ctl, store, tray, openSettings, quests, reminders, notifier, handleAction, exporter, exportNow,
          sprites, loginItem,
        });
      } else {
        // Short delay so the pet is on screen before overdue reminders pop.
        setTimeout(() => reminders.start(), 1500);
      }
    });
  });

  app.on('before-quit', () => { if (ctl) ctl.setQuitting(); });
  app.on('window-all-closed', () => app.quit());
}
