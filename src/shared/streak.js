'use strict';
// Daily streak and combo rules. Days are local calendar days.

const COMBO_WINDOW_MS = 30 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
function dayKey(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function yesterdayKey(ms) {
  const d = new Date(ms);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1).getTime());
}

// Streak after completing a quest at `now`. Same day keeps it, the next day
// adds one, a missed day starts over at 1.
function nextStreak({ streak = 0, lastCompletionDay = null } = {}, now) {
  if (lastCompletionDay === dayKey(now)) return Math.max(1, streak);
  if (lastCompletionDay === yesterdayKey(now)) return streak + 1;
  return 1;
}

// Streak to show right now: still alive if the last completion was today or
// yesterday, otherwise broken (0).
function currentStreak({ streak = 0, lastCompletionDay = null } = {}, now) {
  if (lastCompletionDay === dayKey(now) || lastCompletionDay === yesterdayKey(now)) return streak;
  return 0;
}

// Combo: how many quests in a row were finished within 30 minutes of the previous one.
function nextCombo({ combo = 0, lastCompletionAt = null } = {}, now) {
  if (lastCompletionAt != null && now >= lastCompletionAt && now - lastCompletionAt <= COMBO_WINDOW_MS) {
    return Math.max(1, combo) + 1;
  }
  return 1;
}

module.exports = { COMBO_WINDOW_MS, dayKey, yesterdayKey, nextStreak, currentStreak, nextCombo };
