// Quest rules shared by main (authoritative) and renderer (instant feedback).
// Works as a CommonJS module and as a classic <script> (window.QuestRules).
(function (root) {
  'use strict';

  const SIZES = {
    small: { label: 'Small', short: 'S', xp: 10 },
    medium: { label: 'Medium', short: 'M', xp: 25 },
    boss: { label: 'Boss', short: 'B', xp: 60 },
  };
  const MAX_TITLE = 120;

  // Collapse whitespace and drop control characters (pasted tabs, newlines...).
  function cleanTitle(raw) {
    return String(raw ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function validateQuestInput(input) {
    const title = cleanTitle(input && input.title);
    const size = input && input.size;
    if (!title) return { ok: false, error: 'Give your quest a name.' };
    if (title.length > MAX_TITLE) return { ok: false, error: `Keep it under ${MAX_TITLE} characters.` };
    if (!Object.prototype.hasOwnProperty.call(SIZES, size)) return { ok: false, error: 'Pick a size.' };
    return { ok: true, title, size };
  }

  function createQuest(input, { id, now }) {
    const v = validateQuestInput(input);
    if (!v.ok) return v;
    return {
      ok: true,
      quest: {
        id,
        title: v.title,
        size: v.size,
        notes: '',
        status: 'open',      // open | started
        createdAt: now,
        startedAt: null,
      },
    };
  }

  // "just now", "12m ago", "3h ago", "2d ago"
  function formatAge(ms) {
    const minutes = Math.floor(Math.max(0, ms) / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  const QuestRules = { SIZES, MAX_TITLE, cleanTitle, validateQuestInput, createQuest, formatAge };

  if (typeof module !== 'undefined' && module.exports) module.exports = QuestRules;
  else root.QuestRules = QuestRules;
})(this);
