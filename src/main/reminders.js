'use strict';
// Reminder engine: checks stored due times every 30 seconds (not one long
// setTimeout), so sleep, wake and restarts can't lose a reminder. Several
// reminders due at once fire a few seconds apart. The alarm sound plays at most
// once per `soundEveryMs`, however many quests are waiting; the rest show
// silently. No Electron imports.

const { dueQuests, STAGGER_MS, DEFAULT_INTERVAL_MINUTES, MINUTE } = require('../shared/schedule');

const CHECK_EVERY_MS = 30 * 1000;

function createReminderEngine({
  service, fire, now = Date.now, gapMs = STAGGER_MS, checkEveryMs = CHECK_EVERY_MS,
  soundEveryMs = () => DEFAULT_INTERVAL_MINUTES * MINUTE,
}) {
  let tickAt = null;      // time of the latest check
  let lastSoundAt = null; // check that last played the alarm
  const queue = [];
  let draining = false;
  let interval = null;

  function drain() {
    if (draining) return;
    const id = queue.shift();
    if (id === undefined) return;
    const quest = service.get(id);   // skip if completed or deleted meanwhile
    if (quest) {
      const sound = lastSoundAt === null || tickAt - lastSoundAt >= soundEveryMs();
      if (sound) lastSoundAt = tickAt;
      fire(quest, { sound });
    }
    draining = true;
    setTimeout(() => { draining = false; drain(); }, quest ? gapMs : 0);
  }

  function tick() {
    tickAt = now();
    for (const quest of dueQuests(service.list(), tickAt)) {
      if (queue.includes(quest.id)) continue;
      if (service.isFocusing && service.isFocusing(quest.id)) {
        service.deferReminder(quest.id); // don't interrupt a focus session
        continue;
      }
      // Save the next due time before showing anything, so a crash can't repeat it.
      service.rescheduleAfterFire(quest.id);
      queue.push(quest.id);
    }
    drain();
  }

  return {
    start() {
      if (interval) return;
      tick();
      interval = setInterval(tick, checkEveryMs);
    },
    stop() {
      clearInterval(interval);
      interval = null;
    },
    tick,
    pending: () => queue.slice(),
  };
}

module.exports = { createReminderEngine, CHECK_EVERY_MS };
