// Quest board: add form, quest list, and per-quest actions.
(function () {
  'use strict';

  const { SIZES, validateQuestInput, formatAge } = window.QuestRules;
  const api = window.questpet.quests;

  const form = document.getElementById('add-form');
  const input = document.getElementById('add-title');
  const errorEl = document.getElementById('add-error');
  const listEl = document.getElementById('quest-list');
  const emptyEl = document.getElementById('empty');
  const sizeButtons = [...document.querySelectorAll('.size-btn')];

  let quests = [];
  let size = 'medium';
  let saving = false;

  // ----- Size picker -----
  function selectSize(next) {
    size = next;
    for (const b of sizeButtons) b.setAttribute('aria-checked', String(b.dataset.size === size));
  }
  sizeButtons.forEach((b) => b.addEventListener('click', () => { selectSize(b.dataset.size); input.focus(); }));
  selectSize(size);

  // ----- Errors -----
  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
    input.classList.remove('shake');
    void input.offsetWidth; // restart the animation
    input.classList.add('shake');
  }
  function clearError() { errorEl.hidden = true; }
  input.addEventListener('input', clearError);

  // ----- Adding (Enter submits the form) -----
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (saving) return;
    const check = validateQuestInput({ title: input.value, size });
    if (!check.ok) { showError(check.error); return; }
    saving = true;
    try {
      const res = await api.add(check.title, size);
      if (!res.ok) { showError(res.error); return; }
      input.value = '';
      clearError();
      render(res.quests, res.quest.id, res.focus);
      window.Sfx.play('add');
    } finally {
      saving = false;
      input.focus();
    }
  });

  // ----- List -----
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(label, cls, title, onClick) {
    const b = el('button', `btn small ${cls}`, label);
    b.type = 'button';
    b.title = title;
    b.addEventListener('click', onClick);
    return b;
  }

  // Delete needs a second click within 3 seconds.
  function confirmDelete(btn, quest) {
    if (btn.dataset.armed) {
      run(api.remove(quest.id));
      return;
    }
    btn.dataset.armed = '1';
    btn.textContent = 'SURE?';
    btn.classList.add('armed');
    setTimeout(() => {
      if (!btn.isConnected) return;
      delete btn.dataset.armed;
      btn.textContent = 'DEL';
      btn.classList.remove('armed');
    }, 3000);
  }

  function questItem(q) {
    const size = SIZES[q.size];
    const li = el('li', 'quest');
    li.dataset.id = q.id;
    li.dataset.size = q.size;
    li.dataset.status = q.status;

    const top = el('div', 'quest-top');
    top.append(el('span', 'badge', size.short), el('span', 'quest-title', q.title));

    const focusing = isFocusing(q.id);
    li.classList.toggle('focusing', focusing);

    const meta = el('div', 'quest-meta');
    const age = el('span', 'age', `added ${formatAge(Date.now() - q.createdAt)}`);
    age.dataset.created = q.createdAt;
    meta.append(el('span', 'xp', `+${size.xp} XP`), age);
    if (focusing) meta.append(el('span', 'state', `FOCUS +${window.XpRules.FOCUS_PCT}%`));
    else if (q.status === 'started') meta.append(el('span', 'state', 'IN PROGRESS'));

    li.append(top, meta);

    // 25-minute focus timer for the quest being worked on.
    if (focusing) {
      const row = el('div', 'focus-row');
      const bar = el('div', 'focus-bar');
      bar.append(el('div', 'focus-fill'));
      row.append(el('span', 'focus-time', clock(focus.endsAt - Date.now())), bar);
      li.append(row);
    }

    const actions = el('div', 'quest-actions');
    const startBtn = focusing
      ? button('STOP', 'stop', 'Stop the focus timer (no bonus, no penalty)', () => run(api.stopFocus()))
      : button('START', 'start', 'Start a 25-minute focus session', () => run(api.start(q.id)));
    const doneBtn = button('DONE', 'done', 'Complete this quest', () => completeQuest(q.id, li, doneBtn));
    const delBtn = button('DEL', 'del', 'Delete this quest', () => confirmDelete(delBtn, q));
    actions.append(startBtn, doneBtn, delBtn);

    li.append(actions);
    return li;
  }

  // ----- Focus timer -----
  let focus = null;
  let focusTimer = null;
  const badge = document.getElementById('focus-badge');

  const isFocusing = (id) => !!focus && focus.questId === id && Date.now() < focus.endsAt;
  function clock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }

  function setFocus(next) {
    focus = next && Date.now() < next.endsAt ? next : null;
    clearInterval(focusTimer);
    focusTimer = focus ? setInterval(tickFocus, 1000) : null;
    tickFocus();
  }

  function tickFocus() {
    if (focus && Date.now() >= focus.endsAt) {
      const ended = quests.find((q) => q.id === focus.questId);
      focus = null;
      clearInterval(focusTimer);
      focusTimer = null;
      render(quests);
      window.Sfx.play('focus');
      if (ended) {
        const t = ended.title.length > 28 ? `${ended.title.slice(0, 25)}...` : ended.title;
        window.QuestPetApp.say(`Focus done! Take a break from '${t}'.`);
      }
      return;
    }
    badge.hidden = !focus;
    if (!focus) return;
    const left = focus.endsAt - Date.now();
    const total = focus.endsAt - focus.startedAt;
    badge.textContent = clock(left);
    const li = listEl.querySelector(`[data-id="${CSS.escape(focus.questId)}"]`);
    if (!li) return;
    const t = li.querySelector('.focus-time');
    const fill = li.querySelector('.focus-fill');
    if (t) t.textContent = clock(left);
    // Chunky 24-step bar.
    if (fill) fill.style.width = `${Math.round((1 - left / total) * 24) / 24 * 100}%`;
  }

  // ----- Moods: sleepy when a quest has been waiting more than 3 hours -----
  const SLEEPY_AFTER_MS = 3 * 60 * 60 * 1000;
  function updateMood() {
    const now = Date.now();
    const stale = quests.some((q) => now - q.createdAt > SLEEPY_AFTER_MS && !isFocusing(q.id));
    window.pet.setMood(stale ? 'sleepy' : 'idle');
  }

  async function completeQuest(id, li, btn) {
    btn.disabled = true;
    const rect = li.getBoundingClientRect();
    const res = await api.complete(id);
    if (!res || !res.ok) {
      btn.disabled = false;
      showError((res && res.error) || 'Something went wrong.');
      return;
    }
    clearError();
    render(res.quests, null, res.focus);
    window.Celebrate.questComplete(res, rect);
  }

  async function run(promise) {
    const res = await promise;
    if (!res || !res.ok) { showError((res && res.error) || 'Something went wrong.'); return; }
    clearError();
    render(res.quests, null, res.focus);
  }

  // nextFocus: the focus session from main; leave undefined to keep the current one.
  function render(next, highlightId, nextFocus) {
    quests = next;
    if (nextFocus !== undefined) setFocus(nextFocus);
    listEl.replaceChildren(...quests.map(questItem));
    emptyEl.hidden = quests.length > 0;
    if (highlightId) {
      const li = listEl.querySelector(`[data-id="${CSS.escape(highlightId)}"]`);
      if (li) li.classList.add('new');
    }
    tickFocus();
    updateMood();
  }

  // Refresh the "added ... ago" labels and the pet's mood once a minute.
  function refreshAges() {
    const now = Date.now();
    for (const span of listEl.querySelectorAll('.age')) {
      span.textContent = `added ${formatAge(now - Number(span.dataset.created))}`;
    }
    updateMood();
  }
  setInterval(refreshAges, 60 * 1000);

  async function load() {
    const res = await api.list();
    if (res && res.ok) render(res.quests, null, res.focus);
  }

  // Scroll to a quest and pulse it (used by reminders).
  function highlight(id) {
    const li = listEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!li) return;
    li.scrollIntoView({ block: 'nearest' });
    li.classList.remove('nudge');
    void li.offsetWidth;
    li.classList.add('nudge');
    li.addEventListener('animationend', () => li.classList.remove('nudge'), { once: true });
  }

  window.QuestBoard = {
    load,
    render,
    highlight,
    focus: () => focus,
    onShown() {
      refreshAges();
      input.focus();
    },
  };

  load();
})();
