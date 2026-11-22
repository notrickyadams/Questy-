'use strict';
// Reminder timing rules. All times are epoch milliseconds, so a timer that
// was asleep (PC suspended, app closed) simply finds reminders overdue.

const MINUTE = 60 * 1000;
const SNOOZE_MINUTES = 15;
const DEFAULT_INTERVAL_MINUTES = 60;
const STAGGER_MS = 4000;

// Keep the interval sane: 1 minute to 24 hours.
function clampInterval(minutes) {
  const n = Math.round(Number(minutes));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_INTERVAL_MINUTES;
  return Math.min(24 * 60, Math.max(1, n));
}

function firstDue(now, intervalMinutes) {
  return now + clampInterval(intervalMinutes) * MINUTE;
}

function isDue(quest, now) {
  return quest.reminderDueAt != null && quest.reminderDueAt <= now;
}

// Oldest due first.
function dueQuests(quests, now) {
  return quests.filter((q) => isDue(q, now)).sort((a, b) => a.reminderDueAt - b.reminderDueAt);
}

// After a reminder fires: next one an interval later (counted from now, so a
// long sleep produces one reminder, not a backlog), or none if repeat is off.
function nextAfterFire(now, { repeatReminders = true, reminderIntervalMin = DEFAULT_INTERVAL_MINUTES } = {}) {
  return repeatReminders ? firstDue(now, reminderIntervalMin) : null;
}

function snoozeUntil(now, minutes = SNOOZE_MINUTES) {
  return now + minutes * MINUTE;
}

module.exports = {
  MINUTE, SNOOZE_MINUTES, DEFAULT_INTERVAL_MINUTES, STAGGER_MS,
  clampInterval, firstDue, isDue, dueQuests, nextAfterFire, snoozeUntil,
};
