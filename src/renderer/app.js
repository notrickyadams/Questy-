(function () {
  'use strict';

  const api = window.questpet;
  const root = document.getElementById('root');
  const board = document.getElementById('board');
  const spriteEl = document.getElementById('sprite');
  const views = {
    quests: document.getElementById('view-quests'),
    settings: document.getElementById('view-settings'),
  };

  window.pet = new window.Sprite(document.getElementById('pet'));

  // Equipped loot: hat and skin on the pet, background behind the quest list.
  const BACKGROUNDS = window.LootRules.ITEMS.filter((i) => i.kind === 'background').map((i) => i.id);
  function applyLook(equipped = {}) {
    window.pet.setLook({ hat: equipped.hat, skin: equipped.skin });
    for (const id of BACKGROUNDS) document.getElementById('view-quests').classList.toggle(id, equipped.background === id);
  }

  // Custom PNG sprite sheet, or the built-in pet for 'builtin' or a missing file.
  async function applySprite(id) {
    if (!id || id === 'builtin') return window.pet.setCustomSheet(null);
    const res = await api.sprites.list();
    const sheet = res && res.ok ? res.sheets.find((s) => s.id === id) : null;
    return window.pet.setCustomSheet(sheet || null);
  }

  api.getState().then((state) => {
    if (!state || !state.ok) return;
    window.Hud.set(state.progress);
    window.pet.setStage(state.progress.stage);
    window.Sfx.configure(state.settings);
    applyLook(state.equipped);
    applySprite(state.settings.sprite);
  });

  // Load the pixel font now, while the board is still hidden, so the first
  // open doesn't flash a fallback font.
  document.fonts.load('8px PressStart').catch(() => {});

  const DRAG_THRESHOLD = 4;
  let mode = 'collapsed';
  let busy = false;
  let queue = Promise.resolve();

  // Wait for a paint, but never hang: Chromium pauses animation frames for
  // hidden or covered windows, so fall back to a short timer.
  const nextFrame = () => new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    requestAnimationFrame(() => requestAnimationFrame(finish));
    setTimeout(finish, 50);
  });

  function playAnimation(el, cls) {
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(fallback);
        el.removeEventListener('animationend', done);
        el.classList.remove(cls);
        resolve();
      };
      const fallback = setTimeout(done, 400);
      el.addEventListener('animationend', done);
      el.classList.add(cls);
    });
  }

  function showView(name) {
    for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
    if (name === 'settings' && window.SettingsView) window.SettingsView.load();
    // Only once the board is visible: hidden inputs can't take focus.
    if (name === 'quests' && mode === 'expanded' && !root.classList.contains('hidden')) {
      window.QuestBoard.onShown();
    }
  }

  // Run window transitions one at a time, in order.
  function enqueue(fn) {
    queue = queue.then(fn).catch((err) => console.error(err));
    return queue;
  }

  async function doExpand(view) {
    if (mode === 'expanded') { showView(view); return; }
    busy = true;
    hideBubble();
    root.classList.add('hidden');      // blank for a frame while the window resizes
    await nextFrame();
    const { anchor } = await api.expand();
    root.dataset.anchor = anchor;
    root.dataset.mode = mode = 'expanded';
    showView(view);
    await nextFrame();
    root.classList.remove('hidden');
    if (view === 'quests') window.QuestBoard.onShown();
    await playAnimation(board, 'opening');
    busy = false;
  }

  async function doCollapse() {
    if (mode === 'collapsed') return;
    busy = true;
    if (mode === 'expanded') await playAnimation(board, 'closing');
    hideBubble();
    root.classList.add('hidden');
    await nextFrame();
    await api.collapse();
    root.dataset.mode = mode = 'collapsed';
    await nextFrame();
    root.classList.remove('hidden');
    busy = false;
  }

  const expand = (view = 'quests') => enqueue(() => doExpand(view));
  const collapse = () => enqueue(doCollapse);

  // ----- Sprite: click toggles, drag moves (collapsed only) -----
  let press = null;

  spriteEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    press = { x: e.screenX, y: e.screenY, dragging: false };
    try { spriteEl.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  });

  spriteEl.addEventListener('pointermove', (e) => {
    if (!press || press.dragging || mode !== 'collapsed') return;
    if (Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_THRESHOLD) {
      press.dragging = true;
      api.dragStart();
    }
  });

  function endPress(e) {
    if (!press) return;
    const { dragging } = press;
    press = null;
    if (dragging) api.dragEnd();
    else if (e.type === 'pointerup' && !busy) {
      if (mode === 'expanded') collapse(); else openForBubble();
    }
  }
  spriteEl.addEventListener('pointerup', endPress);
  spriteEl.addEventListener('pointercancel', endPress);
  window.addEventListener('blur', () => { if (press && press.dragging) endPress({ type: 'blur' }); });

  // ----- Keyboard and buttons -----
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') collapse();
  });
  document.getElementById('btn-settings').addEventListener('click', () => showView('settings'));
  document.getElementById('btn-back').addEventListener('click', () => showView('quests'));


  // ----- Reminder pop-out -----
  const bubble = document.getElementById('bubble');
  const bubbleText = document.getElementById('bubble-text');
  const BUBBLE_MS = 15000;
  let bubbleTimer = null;
  let bubbleQuestId = null;

  const shortTitle = (t) => (t.length > 40 ? `${t.slice(0, 37)}...` : t);

  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubble.hidden = true;
  }

  async function showBubble(text, questId) {
    if (mode === 'collapsed') {
      root.classList.add('hidden');
      await nextFrame();
      const { side } = await api.alert();
      if (side) {
        root.dataset.side = side;
        root.dataset.mode = mode = 'alert';
      }
      await nextFrame();
      root.classList.remove('hidden');
    }
    bubbleQuestId = questId;
    bubbleText.textContent = text;
    bubble.hidden = false;
    playAnimation(bubble, 'pop');
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => {
      hideBubble();
      if (mode === 'alert') collapse();
    }, BUBBLE_MS);
  }

  async function doReminder({ id, title }) {
    await showBubble(`Quest '${shortTitle(title)}' is waiting!`, id);
    if (mode === 'expanded') window.QuestBoard.highlight(id);
  }

  // A short message from the pet (e.g. "Focus done!").
  const say = (text) => enqueue(() => showBubble(text, null));

  window.QuestPetApp = { showView, say, applyLook, applySprite };

  // Clicking the pet or bubble during a reminder opens the board on that quest.
  async function openForBubble() {
    const id = bubbleQuestId;
    await expand('quests');
    if (id) window.QuestBoard.highlight(id);
    bubbleQuestId = null;
  }

  bubble.addEventListener('click', () => {
    if (mode === 'expanded') { hideBubble(); return; }
    openForBubble();
  });

  api.on('pet:reminder', (r) => {
    if (r.sound) window.Sfx.play('reminder');
    window.pet.play('excited');
    enqueue(() => doReminder(r));
  });

  // ----- Main process events -----
  api.on('pet:request-collapse', () => collapse());
  api.on('pet:open-settings', () => expand('settings'));
  api.on('pet:open-board', async ({ id } = {}) => {
    await expand('quests');
    if (id) window.QuestBoard.highlight(id);
  });

  // Actions taken from a Windows notification.
  api.on('quests:changed', ({ quests, focus, startedId }) => {
    window.QuestBoard.render(quests, null, focus === undefined ? null : focus);
    if (startedId) window.pet.play('happy');
  });
  api.on('quests:completed', async (res) => {
    window.QuestBoard.render(res.quests, null, res.focus);
    if (bubbleQuestId === res.completed.id) {
      hideBubble();
      bubbleQuestId = null;
      if (mode === 'alert') await collapse();
    }
    if ((res.leveledUp || res.loot) && mode !== 'expanded') await expand('quests');
    window.Celebrate.questComplete(res, spriteEl.getBoundingClientRect());
  });
})();
