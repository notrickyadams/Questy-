// Header (level, XP bar, streak) and the reward sequence after a completion.
(function () {
  'use strict';

  const { STAGES } = window.PetArt;
  const levelEl = document.getElementById('level');
  const fillEl = document.getElementById('xpfill');
  const textEl = document.getElementById('xptext');
  const streakEl = document.getElementById('streak');
  const spriteEl = document.getElementById('sprite');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const Hud = {
    set(p) {
      levelEl.textContent = p.level;
      fillEl.style.width = `${Math.round(p.progress * 100)}%`;
      textEl.textContent = `${p.intoLevel}/${p.needed} XP`;
      streakEl.textContent = p.streak;
    },

    // On a level-up the bar fills to the end first, then restarts.
    async animateTo(before, after) {
      if (after.level === before.level) { Hud.set(after); return; }
      fillEl.style.width = '100%';
      textEl.textContent = `${before.needed}/${before.needed} XP`;
      await wait(450);
      fillEl.classList.add('instant');
      fillEl.style.width = '0%';
      void fillEl.offsetWidth;
      fillEl.classList.remove('instant');
      Hud.set(after);
    },
  };

  function center(rect) {
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  async function levelUp(res) {
    const { after } = res.progress;
    const s = center(spriteEl.getBoundingClientRect());
    window.Sfx.play('levelup');
    window.Fx.flash();
    window.Fx.burst(s.x, s.y);
    window.pet.play('levelup', { nextStage: after.stage });
    const sub = res.evolved ? `EVOLVED: ${STAGES[after.stage].name.toUpperCase()}!` : 'KEEP IT UP!';
    await window.Fx.banner(`LEVEL ${after.level}!`, sub);
  }

  async function lootDrop(item) {
    const s = center(spriteEl.getBoundingClientRect());
    window.Sfx.play('loot');
    window.Fx.burst(s.x, s.y);
    window.pet.play('excited');
    window.dispatchEvent(new CustomEvent('questpet:loot', { detail: item }));
    await window.Fx.banner('LOOT DROP!', `${item.name.toUpperCase()} - EQUIP IN SETTINGS`);
  }

  const Celebrate = {
    // res: result of quests.complete(); rect: where the quest card was.
    async questComplete(res, rect) {
      const c = center(rect);
      window.Sfx.play('complete');
      window.Fx.confetti(c.x, c.y);
      window.Fx.floatText(`+${res.reward.xp} XP`, c.x, c.y - 12, 'xp');
      // Bonus breakdown, one line each, slightly staggered under the XP.
      (res.reward.bonuses || []).forEach((b, i) => {
        setTimeout(() => window.Fx.floatText(`${b.label} +${b.pct}%`, c.x, c.y + 6 + i * 12, 'bonus'), 120 * (i + 1));
      });
      window.pet.play('happy');
      await Hud.animateTo(res.progress.before, res.progress.after);
      if (res.leveledUp) await levelUp(res);
      if (res.loot) await lootDrop(res.loot);
    },
  };

  window.Hud = Hud;
  window.Celebrate = Celebrate;
})();
