'use strict';

const fs = require('fs');
const path = require('path');
const { ipcMain, dialog, shell } = require('electron');
const { clampInterval } = require('../shared/schedule');

function registerIpc({
  ctl, quests, store, notifier, exporter, exportNow, afterComplete, sprites, loginItem,
}) {
  // Only accept messages from our own window.
  const fromPet = (event) => event.sender === ctl.win.webContents;

  // Wrap handlers so a disk error reaches the UI as a message, not a crash.
  const handle = (channel, fn) => ipcMain.handle(channel, async (event, ...args) => {
    if (!fromPet(event)) return null;
    try {
      return await fn(...args);
    } catch (err) {
      console.error(`[ipc] ${channel} failed:`, err);
      return { ok: false, error: 'Could not save. Please try again.' };
    }
  });

  const userSettings = () => {
    const s = store.get().settings;
    return {
      soundEnabled: s.soundEnabled,
      volume: s.volume,
      reminderIntervalMin: s.reminderIntervalMin,
      repeatReminders: s.repeatReminders,
      sprite: s.sprite || 'builtin',
      launchAtStartup: loginItem.get(),
    };
  };

  handle('win:expand', () => ctl.expand());
  handle('win:collapse', () => ctl.collapse());
  handle('win:alert', () => ctl.alert());
  ipcMain.on('win:drag-start', (e) => { if (fromPet(e)) ctl.dragStart(); });
  ipcMain.on('win:drag-end', (e) => { if (fromPet(e)) ctl.dragEnd(); });

  handle('app:state', () => ({
    ok: true,
    progress: quests.progress(),
    settings: userSettings(),
    ...quests.cosmetics(),
  }));

  // ----- Quests -----
  handle('quests:list', () => ({ ok: true, ...quests.snapshot() }));
  handle('quests:add', (input) => quests.add(input));
  handle('quests:start', (id) => quests.start(id));
  handle('focus:stop', () => quests.stopFocus());
  // Completing or deleting also removes that quest's notification.
  handle('quests:complete', (id) => { notifier.dismiss(id); return afterComplete(quests.complete(id)); });
  handle('quests:delete', (id) => { notifier.dismiss(id); return quests.remove(id); });

  // ----- Loot and progress -----
  handle('loot:equip', (kind, itemId) => quests.equip(String(kind), itemId == null ? null : String(itemId)));
  handle('progress:reset', async () => {
    const { response } = await ctl.withoutBlurCollapse(() => dialog.showMessageBox(ctl.win, {
      type: 'warning',
      buttons: ['Reset progress', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      title: 'Reset progress?',
      message: 'Reset your level, XP, streak and loot?',
      detail: 'Your quest list, finished-quest history and Obsidian notes are kept. This cannot be undone.',
    }));
    if (response !== 0) return { ok: false, canceled: true };
    return quests.resetProgress();
  });

  // ----- Settings -----
  handle('settings:get', () => ({ ok: true, settings: userSettings() }));
  handle('settings:update', (patch = {}) => {
    const clean = {};
    if ('reminderIntervalMin' in patch) clean.reminderIntervalMin = clampInterval(patch.reminderIntervalMin);
    if ('repeatReminders' in patch) clean.repeatReminders = !!patch.repeatReminders;
    if ('soundEnabled' in patch) clean.soundEnabled = !!patch.soundEnabled;
    if ('volume' in patch) {
      const v = Number(patch.volume);
      clean.volume = Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6;
    }
    if ('sprite' in patch) {
      const id = String(patch.sprite);
      clean.sprite = id === 'builtin' || sprites.list().some((s) => s.id === id) ? id : 'builtin';
    }
    if (Object.keys(clean).length) store.update((s) => Object.assign(s.settings, clean));
    if ('launchAtStartup' in patch) loginItem.set(!!patch.launchAtStartup);
    return { ok: true, settings: userSettings() };
  });

  // ----- Custom sprites -----
  handle('sprites:list', () => ({ ok: true, sheets: sprites.list() }));
  handle('sprites:open-folder', async () => {
    sprites.ensureFolder();
    const err = await shell.openPath(sprites.dir);
    return { ok: !err, error: err || undefined };
  });

  // ----- Obsidian -----
  handle('obsidian:status', () => exporter.status());
  handle('obsidian:export-now', () => exportNow({ force: true }));
  handle('obsidian:set-subfolder', (name) => {
    exporter.setSubfolder(String(name ?? ''));
    return exportNow();
  });
  handle('obsidian:choose-vault', async () => {
    const current = exporter.status().vaultPath;
    // The folder picker takes focus; don't let that close the board.
    const result = await ctl.withoutBlurCollapse(() => dialog.showOpenDialog(ctl.win, {
      title: 'Choose your Obsidian vault folder',
      defaultPath: current || undefined,
      properties: ['openDirectory'],
    }));
    if (result.canceled || !result.filePaths[0]) return { ok: false, canceled: true, status: exporter.status() };
    const vault = result.filePaths[0];
    const looksLikeVault = fs.existsSync(path.join(vault, '.obsidian'));
    exporter.setVault(vault);
    return { ok: true, looksLikeVault, status: exportNow({ force: true }) };
  });
}

module.exports = { registerIpc };
