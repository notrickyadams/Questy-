'use strict';
// Quests, progress, focus sessions and loot on top of the store. Every change
// is written to disk immediately. No Electron imports, so it is unit-tested
// against a real temp store.

const crypto = require('crypto');
const { createQuest } = require('../shared/quests');
const { levelFromXp, computeReward } = require('../shared/xp');
const { firstDue, nextAfterFire, snoozeUntil } = require('../shared/schedule');
const { dayKey, nextStreak, currentStreak, nextCombo } = require('../shared/streak');
const { rollLoot, byId, KINDS } = require('../shared/loot');

const NOT_FOUND = { ok: false, error: 'That quest no longer exists.' };
const FOCUS_MS = 25 * 60 * 1000;

function createQuestService(store, {
  now = Date.now,
  newId = () => crypto.randomUUID(),
  getSettings = () => store.get().settings || {},
  lootRng = Math.random,
} = {}) {
  let rng = lootRng;

  // Fill in fields that older save files don't have.
  store.update((s) => {
    s.progress = { totalXp: 0, streak: 0, lastCompletionDay: null, lastCompletionAt: null, combo: 0, ...s.progress };
    if (!Array.isArray(s.inventory)) s.inventory = [];
    s.equipped = { hat: null, skin: null, background: null, ...s.equipped };
    if (s.focus === undefined) s.focus = null;
    // Quests saved before reminders existed get one, counted from when they were added.
    for (const q of s.quests) {
      if (q.reminderDueAt === undefined) q.reminderDueAt = firstDue(q.createdAt, getSettings().reminderIntervalMin);
    }
  });

  // Newest first.
  const list = () => store.get().quests.slice().sort((a, b) => b.createdAt - a.createdAt);
  const find = (id) => store.get().quests.find((q) => q.id === id);

  // The active focus session, or null once it has run out.
  function focus() {
    const f = store.get().focus;
    return f && now() < f.endsAt && find(f.questId) ? { ...f } : null;
  }
  const snapshot = () => ({ quests: list(), focus: focus() });

  function add(input) {
    const t = now();
    const result = createQuest(input, { id: newId(), now: t });
    if (!result.ok) return result;
    result.quest.reminderDueAt = firstDue(t, getSettings().reminderIntervalMin);
    result.quest.reminderCount = 0;
    store.update((s) => { s.quests.push(result.quest); });
    return { ok: true, quest: result.quest, ...snapshot() };
  }

  function setReminder(id, dueAt, fired) {
    if (!find(id)) return NOT_FOUND;
    store.update((s) => {
      const q = s.quests.find((x) => x.id === id);
      q.reminderDueAt = dueAt;
      if (fired) {
        q.reminderCount = (q.reminderCount || 0) + 1;
        q.lastRemindedAt = now();
      }
    });
    return { ok: true, quest: find(id), ...snapshot() };
  }

  // Called when a reminder fires: schedule the next one (or none if repeat is off).
  const rescheduleAfterFire = (id) => setReminder(id, nextAfterFire(now(), getSettings()), true);
  const snooze = (id) => setReminder(id, snoozeUntil(now()), false);
  // No nagging during a focus session on that quest: wait until it ends.
  const isFocusing = (id) => { const f = focus(); return !!f && f.questId === id; };
  const deferReminder = (id) => setReminder(id, focus().endsAt, false);

  // Start = mark in progress and run a 25-minute focus session (replacing any other).
  function start(id) {
    if (!find(id)) return NOT_FOUND;
    const t = now();
    store.update((s) => {
      const q = s.quests.find((x) => x.id === id);
      q.status = 'started';
      if (q.startedAt == null) q.startedAt = t;
      s.focus = { questId: id, startedAt: t, endsAt: t + FOCUS_MS };
    });
    return { ok: true, quest: find(id), ...snapshot() };
  }

  // Quitting a focus session early: no bonus, no penalty.
  function stopFocus() {
    store.update((s) => { s.focus = null; });
    return { ok: true, ...snapshot() };
  }

  function progress() {
    const p = store.get().progress;
    return { ...levelFromXp(p.totalXp), streak: currentStreak(p, now()) };
  }

  function cosmetics() {
    const s = store.get();
    return { inventory: s.inventory.slice(), equipped: { ...s.equipped } };
  }

  // Completing awards XP (with streak, combo and focus bonuses), may drop loot,
  // and moves the quest to history (the Obsidian export queue).
  function complete(id) {
    const quest = find(id);
    if (!quest) return NOT_FOUND;
    const t = now();
    const p = store.get().progress;
    const streak = nextStreak(p, t);
    const combo = nextCombo(p, t);
    const focused = isFocusing(id);
    const before = progress();
    const reward = computeReward(quest, { streak, combo, focus: focused });
    const after = { ...levelFromXp(before.totalXp + reward.xp), streak };
    const loot = rollLoot(store.get().inventory, rng);
    const completed = {
      ...quest,
      status: 'done',
      completedAt: t,
      xpEarned: reward.xp,
      levelAtCompletion: after.level,
      streak,
      combo,
      focusBonus: focused,
    };
    store.update((s) => {
      s.quests = s.quests.filter((x) => x.id !== id);
      s.history.push(completed);
      Object.assign(s.progress, {
        totalXp: after.totalXp, streak, combo, lastCompletionDay: dayKey(t), lastCompletionAt: t,
      });
      if (s.focus && s.focus.questId === id) s.focus = null;
      if (loot) s.inventory.push(loot.id);
    });
    return {
      ok: true,
      completed,
      reward,
      combo,
      loot,
      progress: { before, after },
      leveledUp: after.level > before.level,
      evolved: after.stage > before.stage,
      ...snapshot(),
    };
  }

  function remove(id) {
    if (!find(id)) return NOT_FOUND;
    store.update((s) => {
      s.quests = s.quests.filter((x) => x.id !== id);
      if (s.focus && s.focus.questId === id) s.focus = null;
    });
    return { ok: true, ...snapshot() };
  }

  function equip(kind, itemId) {
    if (!KINDS.includes(kind)) return { ok: false, error: 'Unknown slot.' };
    if (itemId != null) {
      const item = byId(itemId);
      if (!item || item.kind !== kind || !store.get().inventory.includes(itemId)) {
        return { ok: false, error: "You don't own that yet." };
      }
    }
    store.update((s) => { s.equipped[kind] = itemId ?? null; });
    return { ok: true, ...cosmetics() };
  }

  // Reset XP, level, streak, combo and loot. Quests and history (and the
  // Obsidian notes) are kept.
  function resetProgress() {
    store.update((s) => {
      s.progress = { totalXp: 0, streak: 0, lastCompletionDay: null, lastCompletionAt: null, combo: 0 };
      s.inventory = [];
      s.equipped = { hat: null, skin: null, background: null };
    });
    return { ok: true, progress: progress(), ...cosmetics() };
  }

  return {
    list,
    get: find,
    snapshot,
    focus,
    add,
    start,
    stopFocus,
    complete,
    remove,
    progress,
    cosmetics,
    equip,
    resetProgress,
    rescheduleAfterFire,
    snooze,
    isFocusing,
    deferReminder,
    setLootRng: (fn) => { rng = fn; },
  };
}

module.exports = { createQuestService, FOCUS_MS };
