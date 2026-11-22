'use strict';
// Native Windows toasts with Start / Snooze 15 min / Complete buttons.
// Buttons open questpet:// links (protocol activation), which reach the
// running app through the single-instance lock. Works even if the app was
// closed when the button was clicked: Windows starts it with the link.

const { Notification } = require('electron');
const { actionUrl } = require('./protocol');

const escapeXml = (s) => String(s).replace(/[<>&'"]/g, (c) => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;',
}[c]));

function reminderToastXml(quest) {
  const id = quest.id;
  return `<toast launch="${escapeXml(actionUrl('open', id))}" activationType="protocol">
  <visual>
    <binding template="ToastGeneric">
      <text>QuestPet</text>
      <text>Quest '${escapeXml(quest.title)}' is waiting!</text>
    </binding>
  </visual>
  <audio silent="true"/>
  <actions>
    <action content="Start" activationType="protocol" arguments="${escapeXml(actionUrl('start', id))}"/>
    <action content="Snooze 15 min" activationType="protocol" arguments="${escapeXml(actionUrl('snooze', id))}"/>
    <action content="Complete" activationType="protocol" arguments="${escapeXml(actionUrl('complete', id))}"/>
  </actions>
</toast>`;
}

function createNotifier({ log = console } = {}) {
  // Keep references so toasts aren't garbage-collected while on screen.
  const open = new Map();
  const listeners = new Set();
  const emit = (event) => listeners.forEach((fn) => fn(event));

  function dismiss(questId) {
    const n = open.get(questId);
    if (n) { n.close(); open.delete(questId); }
  }

  function showReminder(quest) {
    if (!Notification.isSupported()) {
      emit({ type: 'unsupported', questId: quest.id });
      return;
    }
    dismiss(quest.id); // replace an older toast for the same quest
    const n = new Notification({ toastXml: reminderToastXml(quest) });
    n.on('show', () => emit({ type: 'show', questId: quest.id }));
    n.on('failed', (_e, error) => {
      log.warn('[notify] toast failed:', error);
      emit({ type: 'failed', questId: quest.id, error });
    });
    n.on('close', () => { if (open.get(quest.id) === n) open.delete(quest.id); });
    open.set(quest.id, n);
    n.show();
  }

  return { showReminder, dismiss, onEvent: (fn) => listeners.add(fn) };
}

module.exports = { createNotifier, reminderToastXml };
