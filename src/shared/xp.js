// XP, levels and evolution. Works as CommonJS and as a classic <script> (window.XpRules).
(function (root) {
  'use strict';

  const QuestRules = typeof require === 'function' ? require('./quests') : root.QuestRules;

  const BASE = 100;
  const EXPONENT = 1.4;
  const EVOLUTION_LEVELS = [5, 10, 20];

  // XP needed to go from `level` to `level + 1`: 100 * level^1.4 (100, 264, 466, 696, ...).
  function xpToNext(level) {
    return Math.round(BASE * Math.pow(level, EXPONENT));
  }

  // Total XP needed to reach `level` from zero.
  function totalXpForLevel(level) {
    let total = 0;
    for (let l = 1; l < level; l++) total += xpToNext(l);
    return total;
  }

  // 0 = starting form, then one more stage at each of levels 5, 10 and 20.
  function evolutionStage(level) {
    return EVOLUTION_LEVELS.filter((l) => level >= l).length;
  }

  function levelFromXp(totalXp) {
    const total = Math.max(0, Math.floor(Number(totalXp) || 0));
    let level = 1;
    let rest = total;
    while (rest >= xpToNext(level)) {
      rest -= xpToNext(level);
      level++;
    }
    const needed = xpToNext(level);
    return { level, totalXp: total, intoLevel: rest, needed, progress: rest / needed, stage: evolutionStage(level) };
  }

  // Bonus rules (percent of base XP):
  //   streak: +10% per day after the first, capped at +50% (day 2 = +10%, day 6+ = +50%)
  //   combo:  +10% per quest in a row after the first, capped at +30%
  //   focus:  +25% when finished inside a 25-minute focus session
  const STREAK_PCT_PER_DAY = 10;
  const STREAK_PCT_CAP = 50;
  const COMBO_PCT_PER_STEP = 10;
  const COMBO_PCT_CAP = 30;
  const FOCUS_PCT = 25;

  const streakBonusPct = (streak) => Math.min(STREAK_PCT_CAP, STREAK_PCT_PER_DAY * Math.max(0, (streak | 0) - 1));
  const comboBonusPct = (combo) => Math.min(COMBO_PCT_CAP, COMBO_PCT_PER_STEP * Math.max(0, (combo | 0) - 1));

  function computeReward(quest, { streak = 0, combo = 1, focus = false } = {}) {
    const base = QuestRules.SIZES[quest.size].xp;
    const bonuses = [];
    const s = streakBonusPct(streak);
    if (s) bonuses.push({ kind: 'streak', label: `STREAK ${streak}`, pct: s });
    const c = comboBonusPct(combo);
    if (c) bonuses.push({ kind: 'combo', label: `COMBO x${combo}`, pct: c });
    if (focus) bonuses.push({ kind: 'focus', label: 'FOCUS', pct: FOCUS_PCT });
    const pct = bonuses.reduce((sum, b) => sum + b.pct, 0);
    return { xp: Math.round(base * (1 + pct / 100)), base, bonuses };
  }

  const XpRules = {
    EVOLUTION_LEVELS, FOCUS_PCT, xpToNext, totalXpForLevel, evolutionStage, levelFromXp,
    streakBonusPct, comboBonusPct, computeReward,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = XpRules;
  else root.XpRules = XpRules;
})(this);
