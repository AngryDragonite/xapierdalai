import { PROVISIONAL_LEVEL_CURVE, PROVISIONAL_MAX_LEVEL, PROVISIONAL_RANKS } from './gamification.config';

/** XP needed to advance from `level` to `level + 1` (provisional curve, see config). */
export function xpToAdvance(level: number): number {
  return PROVISIONAL_LEVEL_CURVE.base + PROVISIONAL_LEVEL_CURVE.step * (level - 1);
}

/** Cumulative XP thresholds: LEVEL_THRESHOLDS[L] = total XP required to BE at level L (index 0 unused). */
export const LEVEL_THRESHOLDS: number[] = (() => {
  const t = [0, 0];
  for (let l = 2; l <= PROVISIONAL_MAX_LEVEL; l++) t[l] = t[l - 1] + xpToAdvance(l - 1);
  return t;
})();

export function levelForXp(xp: number): number {
  let lvl = 1;
  for (let l = 2; l <= PROVISIONAL_MAX_LEVEL; l++) {
    if (xp >= LEVEL_THRESHOLDS[l]) lvl = l;
    else break;
  }
  return lvl;
}

/** Progress inside the current level. At max level xpForNextLevel = 0. */
export function levelProgress(xp: number, level: number): { xpIntoLevel: number; xpForNextLevel: number } {
  const lvl = Math.min(Math.max(level, 1), PROVISIONAL_MAX_LEVEL);
  if (lvl >= PROVISIONAL_MAX_LEVEL) return { xpIntoLevel: Math.max(0, xp - LEVEL_THRESHOLDS[lvl]), xpForNextLevel: 0 };
  return {
    // stored level may exceed the xp-derived one when XP was reverted (monotonic level) → clamp
    xpIntoLevel: Math.min(Math.max(0, xp - LEVEL_THRESHOLDS[lvl]), xpToAdvance(lvl)),
    xpForNextLevel: xpToAdvance(lvl),
  };
}

export function rankForLevel(level: number): string {
  let name = PROVISIONAL_RANKS[0].name;
  for (const r of PROVISIONAL_RANKS) if (level >= r.minLevel) name = r.name;
  return name;
}
