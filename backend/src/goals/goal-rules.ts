import type { GoalType, Period } from '../shared';
import { DAILY_UNIT_CAPS } from './goals.constants';

/** Plain shape of a goal's plan used by validation (merged current + patch). */
export interface GoalPlan {
  type: GoalType;
  targetValue: number | null;
  unit: string | null;
  recurrencePeriod: Period | null;
  timesPerPeriod: number | null;
  limitedPackages: string[];
  restWeekdays: number[];
  checkpointCount: number;
}

const PERIOD_DAYS: Record<Period, number> = { DAY: 1, WEEK: 7, MONTH: 31 };

/** Goals accounted per period (GoalCycle). Non-cyclic: ONE_TIME and QUANTITATIVE without recurrence. */
export function isCyclic(g: { type: GoalType | string; recurrencePeriod: Period | string | null }): boolean {
  if (g.type === 'RECURRING' || g.type === 'TIME_BASED' || g.type === 'SCREEN_TIME_LIMIT') return true;
  return g.type === 'QUANTITATIVE' && g.recurrencePeriod !== null;
}

/** Target stored in a new cycle. */
export function cycleTargetFor(g: { type: GoalType | string; targetValue: number | null; timesPerPeriod: number | null }): number {
  if (g.type === 'RECURRING') return g.timesPerPeriod ?? 1;
  return g.targetValue ?? 0;
}

/** Fill type-implied fields (minutes unit, default DAY period). Pure. */
export function normalizePlan(p: GoalPlan): GoalPlan {
  const out = { ...p, limitedPackages: [...new Set(p.limitedPackages)], restWeekdays: [...new Set(p.restWeekdays)].sort((a, b) => a - b) };
  if (p.type === 'TIME_BASED' || p.type === 'SCREEN_TIME_LIMIT') {
    out.unit = 'minutes';
    out.recurrencePeriod = p.recurrencePeriod ?? 'DAY';
    out.timesPerPeriod = 1;
  }
  if (p.type === 'QUANTITATIVE' && p.recurrencePeriod) out.timesPerPeriod = 1;
  return out;
}

/** Per-type validation (spec §6). Returns error messages (empty = valid). */
export function validatePlan(p: GoalPlan): string[] {
  const e: string[] = [];
  const hasTarget = p.targetValue !== null && Number.isFinite(p.targetValue);
  if (p.targetValue !== null && (!Number.isFinite(p.targetValue) || p.targetValue < 0)) e.push('targetValue must be a non-negative number');
  if (p.restWeekdays.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) e.push('restWeekdays must contain 0..6');
  if (p.restWeekdays.length >= 7) e.push('restWeekdays cannot cover the whole week');
  if (p.type !== 'SCREEN_TIME_LIMIT' && p.limitedPackages.length) e.push('limitedPackages are only allowed for SCREEN_TIME_LIMIT goals');
  if (isCyclic(p) && p.checkpointCount > 0) e.push('checkpoints are only allowed for ONE_TIME and non-periodic QUANTITATIVE goals'); // TODO(spec §6)

  switch (p.type) {
    case 'ONE_TIME':
      if (p.recurrencePeriod) e.push('ONE_TIME goals cannot have recurrence');
      break;
    case 'RECURRING':
      if (!p.recurrencePeriod || !p.timesPerPeriod) e.push('RECURRING goals need recurrence {period, timesPerPeriod}');
      else if (!Number.isInteger(p.timesPerPeriod) || p.timesPerPeriod < 1) e.push('recurrence.timesPerPeriod must be >= 1');
      else if (p.recurrencePeriod !== 'DAY' && p.timesPerPeriod > PERIOD_DAYS[p.recurrencePeriod] * 24)
        e.push('recurrence.timesPerPeriod is unrealistically high');
      break;
    case 'QUANTITATIVE':
      if (!hasTarget || (p.targetValue as number) <= 0) e.push('QUANTITATIVE goals need targetValue > 0');
      if (!p.unit || !p.unit.trim()) e.push('QUANTITATIVE goals need a unit');
      if (p.unit && p.recurrencePeriod && DAILY_UNIT_CAPS[p.unit.toLowerCase()] && hasTarget) {
        const cap = DAILY_UNIT_CAPS[p.unit.toLowerCase()] * PERIOD_DAYS[p.recurrencePeriod];
        if ((p.targetValue as number) > cap) e.push('targetValue exceeds the time available in the period');
      }
      break;
    case 'TIME_BASED':
      if (!hasTarget || (p.targetValue as number) <= 0) e.push('TIME_BASED goals need targetValue (minutes) > 0');
      else if (p.recurrencePeriod && (p.targetValue as number) > 1440 * PERIOD_DAYS[p.recurrencePeriod]) e.push('targetValue exceeds minutes available in the period');
      break;
    case 'SCREEN_TIME_LIMIT':
      if (!p.limitedPackages.length) e.push('SCREEN_TIME_LIMIT goals need limitedPackages');
      if (!hasTarget) e.push('SCREEN_TIME_LIMIT goals need targetValue (minutes)');
      else if (p.recurrencePeriod && (p.targetValue as number) > 1440 * PERIOD_DAYS[p.recurrencePeriod]) e.push('targetValue exceeds minutes available in the period');
      break;
  }
  return e;
}

/** Physical per-day cap for a unit (minutes → 1440), null when unknown. */
export function dailyCapForUnit(unit: string | null): number | null {
  if (!unit) return null;
  return DAILY_UNIT_CAPS[unit.trim().toLowerCase()] ?? null;
}
