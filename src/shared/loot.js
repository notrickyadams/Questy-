// Cosmetic loot. Works as CommonJS and as a classic <script> (window.LootRules).
(function (root) {
  'use strict';

  const DROP_CHANCE = 0.2;

  const ITEMS = [
    { id: 'hat-party', kind: 'hat', name: 'Party Hat' },
    { id: 'hat-top', kind: 'hat', name: 'Top Hat' },
    { id: 'hat-wizard', kind: 'hat', name: 'Wizard Hat' },
    { id: 'hat-bow', kind: 'hat', name: 'Red Bow' },
    { id: 'hat-cap', kind: 'hat', name: 'Cap' },
    { id: 'skin-sunset', kind: 'skin', name: 'Sunset Skin' },
    { id: 'skin-ghost', kind: 'skin', name: 'Ghost Skin' },
    { id: 'skin-berry', kind: 'skin', name: 'Berry Skin' },
    { id: 'skin-sea', kind: 'skin', name: 'Sea Skin' },
    { id: 'bg-stars', kind: 'background', name: 'Starfield' },
    { id: 'bg-grass', kind: 'background', name: 'Meadow' },
    { id: 'bg-sunset', kind: 'background', name: 'Dusk Sky' },
    { id: 'bg-grid', kind: 'background', name: 'Retro Grid' },
  ];
  const KINDS = ['hat', 'skin', 'background'];
  const byId = (id) => ITEMS.find((i) => i.id === id) || null;

  // 20% chance of an item you don't own yet. Nothing once you own them all.
  function rollLoot(owned, rng = Math.random) {
    if (rng() >= DROP_CHANCE) return null;
    const pool = ITEMS.filter((i) => !owned.includes(i.id));
    if (!pool.length) return null;
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  }

  const LootRules = { DROP_CHANCE, ITEMS, KINDS, byId, rollLoot };

  if (typeof module !== 'undefined' && module.exports) module.exports = LootRules;
  else root.LootRules = LootRules;
})(this);
