// Settings view: reminders, sound, startup, pet sprite, wardrobe and reset.
// (The Obsidian section lives in obsidian.js.)
(function () {
  'use strict';

  const api = window.questpet;
  const { ITEMS, KINDS, byId } = window.LootRules;
  const $ = (id) => document.getElementById(id);

  const interval = $('set-interval');
  const repeat = $('set-repeat');
  const sound = $('set-sound');
  const volume = $('set-volume');
  const startup = $('set-startup');
  const spriteSel = $('set-sprite');
  const wardrobe = $('wardrobe');
  const lootCount = $('loot-count');
  const statusEl = $('set-status');

  const KIND_LABEL = { hat: 'HATS', skin: 'SKINS', background: 'BACKGROUNDS' };
  let inventory = [];
  let equipped = { hat: null, skin: null, background: null };

  function status(text) {
    statusEl.textContent = text;
  }

  function fill(settings) {
    interval.value = settings.reminderIntervalMin;
    repeat.checked = settings.repeatReminders;
    sound.checked = settings.soundEnabled;
    volume.value = Math.round(settings.volume * 100);
    volume.disabled = !settings.soundEnabled;
    startup.checked = settings.launchAtStartup;
    spriteSel.dataset.current = settings.sprite;
  }

  async function save(patch) {
    const res = await api.settings.update(patch);
    if (!res || !res.ok) { status((res && res.error) || 'Could not save.'); return null; }
    fill(res.settings);
    window.Sfx.configure(res.settings);
    status('SAVED');
    return res.settings;
  }

  interval.addEventListener('change', () => save({ reminderIntervalMin: Number(interval.value) }));
  repeat.addEventListener('change', () => save({ repeatReminders: repeat.checked }));
  sound.addEventListener('change', () => save({ soundEnabled: sound.checked }));
  volume.addEventListener('input', () => window.Sfx.configure({ volume: volume.value / 100 }));
  volume.addEventListener('change', () => save({ volume: volume.value / 100 }));
  $('set-test-sound').addEventListener('click', () => window.Sfx.play('complete'));
  startup.addEventListener('change', () => save({ launchAtStartup: startup.checked }));

  // ----- Sprite sheets -----
  async function loadSprites(current) {
    const res = await api.sprites.list();
    const sheets = res && res.ok ? res.sheets : [];
    const opts = [{ id: 'builtin', name: 'Built-in pet' }, ...sheets];
    spriteSel.replaceChildren(...opts.map((s) => {
      const o = document.createElement('option');
      o.value = s.id;
      o.textContent = s.frames ? `${s.name} (${s.frames}f)` : s.name;
      return o;
    }));
    spriteSel.value = opts.some((o) => o.id === current) ? current : 'builtin';
  }
  spriteSel.addEventListener('change', async () => {
    const saved = await save({ sprite: spriteSel.value });
    if (saved) await window.QuestPetApp.applySprite(saved.sprite);
  });
  $('set-sprite-folder').addEventListener('click', async () => {
    const res = await api.sprites.openFolder();
    status(res && res.ok ? 'Folder opened. Reopen settings after adding a PNG.' : 'Could not open the folder.');
  });

  // ----- Wardrobe -----
  function renderWardrobe() {
    lootCount.textContent = `${inventory.length}/${ITEMS.length} FOUND`;
    const groups = KINDS.map((kind) => {
      const group = document.createElement('div');
      group.className = 'wardrobe-group';
      const h = document.createElement('p');
      h.className = 'muted tiny';
      h.textContent = KIND_LABEL[kind];
      const row = document.createElement('div');
      row.className = 'wardrobe-row';
      const owned = inventory.map(byId).filter((i) => i && i.kind === kind);
      if (!owned.length) {
        const none = document.createElement('span');
        none.className = 'muted tiny';
        none.textContent = 'None found yet. Finish quests for loot!';
        row.append(none);
      }
      for (const item of owned) {
        const on = equipped[kind] === item.id;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `btn small chip${on ? ' on' : ''}`;
        b.dataset.item = item.id;
        b.setAttribute('aria-pressed', String(on));
        b.textContent = item.name.toUpperCase();
        b.title = on ? 'Click to take it off' : 'Click to equip';
        b.addEventListener('click', () => equip(kind, on ? null : item.id));
        row.append(b);
      }
      group.append(h, row);
      return group;
    });
    wardrobe.replaceChildren(...groups);
  }

  function setCosmetics(c) {
    if (c.inventory) inventory = c.inventory;
    if (c.equipped) equipped = c.equipped;
    renderWardrobe();
    window.QuestPetApp.applyLook(equipped);
  }

  async function equip(kind, itemId) {
    const res = await api.loot.equip(kind, itemId);
    if (!res || !res.ok) { status((res && res.error) || 'Could not equip.'); return; }
    setCosmetics(res);
    status(itemId ? `EQUIPPED ${byId(itemId).name.toUpperCase()}` : 'TAKEN OFF');
  }

  window.addEventListener('questpet:loot', (e) => {
    if (!inventory.includes(e.detail.id)) inventory = [...inventory, e.detail.id];
    renderWardrobe();
  });

  // ----- Reset -----
  $('set-reset').addEventListener('click', async () => {
    const res = await api.settings.resetProgress();
    if (!res || !res.ok) { if (!res || !res.canceled) status('Could not reset.'); return; }
    window.Hud.set(res.progress);
    window.pet.setStage(res.progress.stage);
    setCosmetics(res);
    status('PROGRESS RESET');
  });

  async function load() {
    status('');
    const [s, state] = await Promise.all([api.settings.get(), api.getState()]);
    if (s && s.ok) {
      fill(s.settings);
      await loadSprites(s.settings.sprite);
    }
    if (state && state.ok) setCosmetics(state);
  }

  window.SettingsView = { load };
  load();
})();
