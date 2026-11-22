'use strict';
// JSON state file with atomic writes (temp file + fsync + rename).
// Pure Node: no Electron imports, so it can be unit-tested directly.

const fs = require('fs');
const path = require('path');

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function writeJsonAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fs.openSync(tmp, 'w');
  try {
    fs.writeSync(fd, JSON.stringify(data, null, 2));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  // Antivirus or indexers can briefly lock the target on Windows; retry a few times.
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (err) {
      const retryable = ['EPERM', 'EBUSY', 'EACCES'].includes(err.code);
      if (!retryable || attempt >= 5) {
        try { fs.unlinkSync(tmp); } catch { /* ignore */ }
        throw err;
      }
      sleepSync(25 * (attempt + 1));
    }
  }
}

// Returns parsed JSON, or null when missing. A corrupt file is moved aside
// (never silently overwritten) so it can be recovered by hand.
function readJson(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
  try {
    return JSON.parse(text);
  } catch {
    const aside = `${file}.corrupt-${Date.now()}`;
    try { fs.renameSync(file, aside); } catch { /* ignore */ }
    console.warn(`[store] ${file} was unreadable; moved to ${aside}`);
    return null;
  }
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// Fill in missing keys from defaults, recursively. Arrays and scalars from data win.
function mergeDefaults(defaults, data) {
  if (!isPlainObject(defaults)) return data === undefined ? defaults : data;
  const out = {};
  const src = isPlainObject(data) ? data : {};
  for (const key of Object.keys(defaults)) {
    out[key] = key in src ? mergeDefaults(defaults[key], src[key]) : structuredClone(defaults[key]);
  }
  for (const key of Object.keys(src)) {
    if (!(key in out)) out[key] = src[key];
  }
  return out;
}

function createStore(file, defaults) {
  let state = mergeDefaults(defaults, readJson(file) ?? {});
  return {
    file,
    get: () => state,
    update(mutator) {
      mutator(state);
      writeJsonAtomic(file, state);
      return state;
    },
    reset() {
      state = structuredClone(defaults);
      writeJsonAtomic(file, state);
      return state;
    },
  };
}

module.exports = { createStore, writeJsonAtomic, readJson, mergeDefaults };
