'use strict';
// The renderer's only door to the main process (contextIsolation on).

const { contextBridge, ipcRenderer } = require('electron');

const EVENTS = new Set([
  'pet:request-collapse',
  'pet:open-settings',
  'pet:open-board',
  'pet:reminder',
  'quests:changed',
  'quests:completed',
  'obsidian:status',
]);

contextBridge.exposeInMainWorld('questpet', {
  expand: () => ipcRenderer.invoke('win:expand'),
  collapse: () => ipcRenderer.invoke('win:collapse'),
  alert: () => ipcRenderer.invoke('win:alert'),
  dragStart: () => ipcRenderer.send('win:drag-start'),
  dragEnd: () => ipcRenderer.send('win:drag-end'),
  getState: () => ipcRenderer.invoke('app:state'),
  obsidian: {
    status: () => ipcRenderer.invoke('obsidian:status'),
    chooseVault: () => ipcRenderer.invoke('obsidian:choose-vault'),
    setSubfolder: (name) => ipcRenderer.invoke('obsidian:set-subfolder', name),
    exportNow: () => ipcRenderer.invoke('obsidian:export-now'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch) => ipcRenderer.invoke('settings:update', patch),
    resetProgress: () => ipcRenderer.invoke('progress:reset'),
  },
  loot: {
    equip: (kind, itemId) => ipcRenderer.invoke('loot:equip', kind, itemId),
  },
  sprites: {
    list: () => ipcRenderer.invoke('sprites:list'),
    openFolder: () => ipcRenderer.invoke('sprites:open-folder'),
  },
  quests: {
    list: () => ipcRenderer.invoke('quests:list'),
    add: (title, size) => ipcRenderer.invoke('quests:add', { title, size }),
    start: (id) => ipcRenderer.invoke('quests:start', id),
    stopFocus: () => ipcRenderer.invoke('focus:stop'),
    complete: (id) => ipcRenderer.invoke('quests:complete', id),
    remove: (id) => ipcRenderer.invoke('quests:delete', id),
  },
  on(channel, callback) {
    if (!EVENTS.has(channel)) throw new Error(`Unknown event: ${channel}`);
    const listener = (_event, ...args) => callback(...args);
    ipcRenderer.on(channel, listener);
    return () => ipcRenderer.removeListener(channel, listener);
  },
});
