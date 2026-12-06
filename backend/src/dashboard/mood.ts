import type { CharacterMood } from '../shared';
import { PROVISIONAL_DISAPPOINTED_FROM_MINUTE } from './dashboard.constants';

export interface MoodInput {
  /** minutes since local midnight */
  localMinute: number;
  planItems: number;
  planPercent: number;
  limitExceeded: boolean;
  isRestDay: boolean;
}

/**
 * Character mood on the dashboard (spec §5.1). Never sincere praise – the best mood is GRUDGING_RESPECT.
 * Rules in priority order:
 *  1. any limit exceeded today            → FURIOUS
 *  2. rest day                            → NEUTRAL (no roasting for paused goals, spec §9)
 *  3. plan has items and is 100 % done     → GRUDGING_RESPECT
 *  4. plan has items, 0 % done, afternoon → DISAPPOINTED
 *  5. otherwise                           → NEUTRAL
 */
export function deriveMood(i: MoodInput): CharacterMood {
  if (i.limitExceeded) return 'FURIOUS';
  if (i.isRestDay) return 'NEUTRAL';
  if (i.planItems > 0 && i.planPercent >= 100) return 'GRUDGING_RESPECT';
  if (i.planItems > 0 && i.planPercent === 0 && i.localMinute >= PROVISIONAL_DISAPPOINTED_FROM_MINUTE) return 'DISAPPOINTED';
  return 'NEUTRAL';
}
