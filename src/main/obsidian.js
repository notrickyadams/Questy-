'use strict';
// Obsidian export. Every completed quest stays in history with
// `exported: false` until its note and daily-log line are written, so
// history doubles as the retry queue and nothing is lost while the vault is
// missing or locked. Each step is recorded on the entry, so a retry never
// writes the same note or daily line twice. No Electron imports.

const fs = require('fs');
const path = require('path');
const { sanitizeFilename, uniqueName } = require('../shared/sanitize');
const { SIZES } = require('../shared/quests');
const { levelFromXp } = require('../shared/xp');

const DEFAULT_SUBFOLDER = 'QuestPet';
const HALL_OF_FAME = 'Hall of Fame.md';

// ---------- formatting helpers (local time) ----------
const pad = (n) => String(n).padStart(2, '0');
const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const timeOf = (ms) => { const d = new Date(ms); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const isoLocal = (ms) => `${dayOf(ms)}T${timeOf(ms)}:${pad(new Date(ms).getSeconds())}`;
const sizeLabel = (size) => (SIZES[size] ? SIZES[size].label : size);
const yamlString = (s) => JSON.stringify(String(s)); // a JSON string is valid YAML
const blockId = (id) => `qp-${String(id).replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}`;

function durationMinutes(q) {
  return Math.max(0, Math.round((q.completedAt - q.createdAt) / 60000));
}

function questNote(q) {
  const lines = [
    '---',
    `title: ${yamlString(q.title)}`,
    `size: ${sizeLabel(q.size)}`,
    `xp_earned: ${q.xpEarned ?? 0}`,
    `created: ${isoLocal(q.createdAt)}`,
  ];
  if (q.startedAt) lines.push(`started: ${isoLocal(q.startedAt)}`);
  lines.push(
    `completed: ${isoLocal(q.completedAt)}`,
    `duration_minutes: ${durationMinutes(q)}`,
    `streak: ${q.streak ?? 0}`,
    `level_at_completion: ${q.levelAtCompletion ?? 1}`,
    'tags: [quest]',
    `questpet_id: ${yamlString(q.id)}`,
    '---',
    '',
    `# ${q.title}`,
    '',
  );
  if (q.notes && q.notes.trim()) lines.push(q.notes.trim(), '');
  return lines.join('\n');
}

function dailyLine(q) {
  return `- [x] ${q.title} (${sizeLabel(q.size)}, +${q.xpEarned ?? 0} XP) completed ${timeOf(q.completedAt)} ^${blockId(q.id)}`;
}

function hallOfFame(history, progress, subfolder, now) {
  const done = history.filter((q) => q.exported && q.notePath);
  const from = JSON.stringify(`${subfolder}/Quests`);
  const lvl = levelFromXp(progress.totalXp);
  const link = (q) => `[[${q.notePath.replace(/\.md$/, '')}\\|${q.title.replace(/[|\]]/g, '-')}]]`;

  const perDay = new Map();
  for (const q of done) {
    const d = dayOf(q.completedAt);
    const row = perDay.get(d) || { count: 0, xp: 0 };
    row.count++;
    row.xp += q.xpEarned || 0;
    perDay.set(d, row);
  }
  const bosses = done.filter((q) => q.size === 'boss')
    .sort((a, b) => (b.xpEarned - a.xpEarned) || (durationMinutes(b) - durationMinutes(a)))
    .slice(0, 10);
  const recent = done.slice().sort((a, b) => b.completedAt - a.completedAt).slice(0, 50);

  const out = [
    '---',
    'tags: [questpet]',
    '---',
    '',
    '# Hall of Fame',
    '',
    `> Kept up to date by QuestPet (last update ${dayOf(now)} ${timeOf(now)}). Edits to this note will be overwritten.`,
    '',
    `**Level ${lvl.level}** · **${progress.totalXp} XP** total · **${done.length}** quests finished · current streak **${progress.streak ?? 0}** days`,
    '',
    '## Live views (needs the Dataview plugin)',
    '',
    '### All finished quests',
    '```dataview',
    'TABLE size AS "Size", xp_earned AS "XP", completed AS "Completed", duration_minutes AS "Minutes"',
    `FROM ${from}`,
    'WHERE contains(tags, "quest")',
    'SORT completed DESC',
    '```',
    '',
    '### Total XP',
    '```dataview',
    'TABLE WITHOUT ID sum(rows.xp_earned) AS "Total XP", length(rows) AS "Quests"',
    `FROM ${from}`,
    'WHERE contains(tags, "quest")',
    'GROUP BY true',
    '```',
    '',
    '### Quests per day',
    '```dataview',
    'TABLE WITHOUT ID key AS "Day", length(rows) AS "Quests", sum(rows.xp_earned) AS "XP"',
    `FROM ${from}`,
    'WHERE contains(tags, "quest")',
    'GROUP BY dateformat(completed, "yyyy-MM-dd")',
    'SORT key DESC',
    '```',
    '',
    '### Current streak',
    '```dataview',
    'TABLE WITHOUT ID streak AS "Streak (days)", completed AS "As of"',
    `FROM ${from}`,
    'WHERE contains(tags, "quest")',
    'SORT completed DESC',
    'LIMIT 1',
    '```',
    '',
    '### Biggest boss quests',
    '```dataview',
    'TABLE xp_earned AS "XP", duration_minutes AS "Minutes", completed AS "Completed"',
    `FROM ${from}`,
    'WHERE size = "Boss"',
    'SORT xp_earned DESC, duration_minutes DESC',
    'LIMIT 10',
    '```',
    '',
    '## Snapshot (plain Markdown, no plugin needed)',
    '',
    `- Total XP: ${progress.totalXp}`,
    `- Level: ${lvl.level}`,
    `- Quests finished: ${done.length}`,
    `- Current streak: ${progress.streak ?? 0} days`,
    '',
    '### Quests per day',
    '',
  ];
  if (perDay.size) {
    out.push('| Day | Quests | XP |', '| --- | ---: | ---: |');
    for (const [d, r] of [...perDay].sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 30)) {
      out.push(`| ${d} | ${r.count} | ${r.xp} |`);
    }
  } else out.push('_No quests yet._');
  out.push('', '### Biggest boss quests', '');
  if (bosses.length) {
    out.push('| Quest | XP | Minutes | Completed |', '| --- | ---: | ---: | --- |');
    for (const q of bosses) out.push(`| ${link(q)} | ${q.xpEarned} | ${durationMinutes(q)} | ${dayOf(q.completedAt)} |`);
  } else out.push('_No boss quests yet._');
  out.push('', `### Latest ${recent.length} finished quests`, '');
  if (recent.length) {
    for (const q of recent) out.push(`- ${dayOf(q.completedAt)} ${link(q).replace('\\|', '|')} (${sizeLabel(q.size)}, +${q.xpEarned} XP)`);
  } else out.push('_No quests yet._');
  out.push('');
  return out.join('\n');
}

// ---------- errors ----------
function friendlyError(err) {
  switch (err && err.code) {
    case 'VAULT_MISSING':
    case 'ENOENT':
      return 'Vault folder not found. Is the drive connected?';
    case 'EACCES':
    case 'EPERM':
      return "QuestPet isn't allowed to write to the vault folder.";
    case 'EBUSY':
      return 'A file in the vault is busy. Is it open in another app?';
    case 'ENOSPC':
      return 'The vault drive is full.';
    default:
      return `Couldn't write to the vault${err && err.code ? ` (${err.code})` : ''}.`;
  }
}

// ---------- exporter ----------
function createExporter({ store, now = Date.now, log = console }) {
  let lastError = null;
  let lastExportAt = null;

  const config = () => {
    const s = store.get().settings;
    return {
      vaultPath: s.obsidianVault || null,
      subfolder: sanitizeFilename(s.obsidianSubfolder || DEFAULT_SUBFOLDER, { fallback: DEFAULT_SUBFOLDER }),
    };
  };
  const pendingIds = () => store.get().history.filter((q) => !q.exported).map((q) => q.id);

  function status() {
    const { vaultPath, subfolder } = config();
    const pending = pendingIds().length;
    let state = 'ok';
    if (!vaultPath) state = 'unset';
    else if (lastError) state = 'error';
    else if (pending) state = 'pending';
    return { state, pending, vaultPath, subfolder, message: lastError, lastExportAt };
  }

  // Mutate one history entry and save immediately.
  function mark(id, changes) {
    store.update((s) => { Object.assign(s.history.find((q) => q.id === id), changes); });
  }

  function writeQuestNote(base, q) {
    const dir = path.join(base, 'Quests');
    fs.mkdirSync(dir, { recursive: true });
    const name = sanitizeFilename(`${dayOf(q.completedAt)} ${q.title}`);
    const marker = `questpet_id: ${yamlString(q.id)}`;
    let existing = null;
    // If an earlier attempt already wrote this quest's note, reuse it.
    const file = uniqueName(name, '.md', (candidate) => {
      const p = path.join(dir, candidate);
      if (!fs.existsSync(p)) return true;
      if (fs.readFileSync(p, 'utf8').includes(marker)) { existing = candidate; return true; }
      return false;
    });
    if (!existing) fs.writeFileSync(path.join(dir, file), questNote(q), { flag: 'wx' });
    return file;
  }

  function appendDaily(base, q) {
    const dir = path.join(base, 'Daily');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${dayOf(q.completedAt)}.md`);
    let text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
    if (text !== null && text.includes(`^${blockId(q.id)}`)) return; // already there
    if (text === null) text = `# ${dayOf(q.completedAt)}\n\n`;
    else if (text && !text.endsWith('\n')) text += '\n';
    fs.writeFileSync(file, `${text}${dailyLine(q)}\n`);
  }

  function writeHallOfFame(base, subfolder) {
    const s = store.get();
    fs.mkdirSync(base, { recursive: true });
    fs.writeFileSync(path.join(base, HALL_OF_FAME), hallOfFame(s.history, s.progress, subfolder, now()));
  }

  // Export everything pending. Safe to call any time; stops at the first error
  // and leaves the rest queued for the next try.
  function flush({ force = false } = {}) {
    const { vaultPath, subfolder } = config();
    if (!vaultPath) { lastError = null; return status(); }
    const base = path.join(vaultPath, subfolder);
    let wrote = 0;
    try {
      // Never create the vault itself: a missing folder usually means an unplugged drive.
      if (!fs.existsSync(vaultPath) || !fs.statSync(vaultPath).isDirectory()) {
        throw Object.assign(new Error('vault missing'), { code: 'VAULT_MISSING' });
      }
      for (const id of pendingIds()) {
        const q = store.get().history.find((h) => h.id === id);
        if (!q.notePath) {
          const file = writeQuestNote(base, q);
          mark(id, { notePath: `${subfolder}/Quests/${file}` });
        }
        if (!q.dailyWritten) {
          appendDaily(base, q);
          mark(id, { dailyWritten: true });
        }
        mark(id, { exported: true, exportedAt: now() });
        wrote++;
      }
      if (wrote || force || !fs.existsSync(path.join(base, HALL_OF_FAME))) writeHallOfFame(base, subfolder);
      lastError = null;
      if (wrote) lastExportAt = now();
    } catch (err) {
      lastError = friendlyError(err);
      log.warn('[obsidian] export failed:', err.code || err.message);
    }
    return status();
  }

  function setVault(vaultPath) {
    store.update((s) => { s.settings.obsidianVault = vaultPath || null; });
    return flush({ force: true });
  }

  function setSubfolder(name) {
    const clean = sanitizeFilename(name || DEFAULT_SUBFOLDER, { fallback: DEFAULT_SUBFOLDER });
    store.update((s) => { s.settings.obsidianSubfolder = clean; });
    return flush({ force: true });
  }

  return { flush, status, setVault, setSubfolder, config };
}

module.exports = {
  createExporter, questNote, dailyLine, hallOfFame, friendlyError, dayOf, DEFAULT_SUBFOLDER, HALL_OF_FAME,
};
