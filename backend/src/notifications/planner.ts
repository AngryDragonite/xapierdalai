/** Pure planning helpers (no I/O) – unit tested. All minutes are local minutes-of-day (0..1439). */
import type { NotificationTrigger } from '../shared';
import {
  GOAL_RELATED_TRIGGERS,
  PROVISIONAL_DEADLINE_SOON_DAYS,
  PROVISIONAL_NO_PROGRESS_AFTER_MIN,
  PROVISIONAL_STREAK_RISK_AFTER_MIN,
  PROVISIONAL_TRIGGER_PRIORITY,
} from './notifications.config';

export interface MinuteRange {
  startMinute: number;
  endMinute: number;
}

/** [start, end) – wraps over midnight when start > end. */
export function inRange(minute: number, r: MinuteRange): boolean {
  if (r.startMinute === r.endMinute) return false;
  return r.startMinute < r.endMinute ? minute >= r.startMinute && minute < r.endMinute : minute >= r.startMinute || minute < r.endMinute;
}

export function parseQuietHours(raw: unknown): MinuteRange[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((q): q is MinuteRange => !!q && typeof q === 'object' && Number.isFinite((q as MinuteRange).startMinute) && Number.isFinite((q as MinuteRange).endMinute))
    .map((q) => ({ startMinute: q.startMinute, endMinute: q.endMinute }));
}

export interface WindowSettings {
  windowStart: number;
  windowEnd: number;
  quietHours: MinuteRange[];
}

export function isAllowedMinute(minute: number, s: WindowSettings): boolean {
  return inRange(minute, { startMinute: s.windowStart, endMinute: s.windowEnd }) && !s.quietHours.some((q) => inRange(minute, q));
}

/** Allowed minutes of the day strictly after `afterMinute` (use -1 for the whole day). */
export function allowedMinutes(s: WindowSettings, afterMinute = -1): number[] {
  const out: number[] = [];
  for (let m = Math.max(0, afterMinute + 1); m < 1440; m++) if (isAllowedMinute(m, s)) out.push(m);
  return out;
}

/** Next allowed minute today after `afterMinute` (inclusive of `afterMinute` itself when allowed). */
export function nextAllowedMinute(s: WindowSettings, fromMinute: number): number | null {
  for (let m = Math.max(0, fromMinute); m < 1440; m++) if (isAllowedMinute(m, s)) return m;
  return null;
}

export function remainingBudget(budget: number, usedOrScheduled: number): number {
  return Math.max(0, Math.floor(budget) - usedOrScheduled);
}

/**
 * Random jittered slots: the remaining allowed minutes are split into `count` equal segments and one
 * random minute is drawn from each – spread across the window, different times every day.
 */
export function planSlots(s: WindowSettings, count: number, afterMinute: number, rng: () => number = Math.random): number[] {
  const mins = allowedMinutes(s, afterMinute);
  const n = Math.min(Math.max(0, Math.floor(count)), mins.length);
  if (n === 0) return [];
  const seg = mins.length / n;
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * seg);
    const to = Math.max(from + 1, Math.floor((i + 1) * seg));
    out.push(mins[from + Math.floor(rng() * (to - from))]);
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

export interface TriggerFacts {
  isRestDay: boolean;
  activeGoalsCount: number;
  progressEntriesToday: number;
  globalStreak: number;
  exceededLimits: unknown[];
  goals: { deadlineInDays: number | null; progressPercent: number | null }[];
}

/** Triggers detectable from the current context at slot time. TODO(spec §9): rules provisional. */
export function deriveTriggers(f: TriggerFacts, localMinute: number): NotificationTrigger[] {
  const out: NotificationTrigger[] = [];
  if (f.exceededLimits.length) out.push('LIMIT_EXCEEDED');
  if (!f.isRestDay) {
    if (f.goals.some((g) => g.deadlineInDays !== null && g.deadlineInDays >= 0 && g.deadlineInDays <= PROVISIONAL_DEADLINE_SOON_DAYS && (g.progressPercent ?? 0) < 100))
      out.push('DEADLINE_SOON');
    if (f.activeGoalsCount > 0 && f.progressEntriesToday === 0 && localMinute >= PROVISIONAL_NO_PROGRESS_AFTER_MIN) out.push('NO_PROGRESS');
    if (f.globalStreak > 0 && f.progressEntriesToday === 0 && localMinute >= PROVISIONAL_STREAK_RISK_AFTER_MIN) out.push('STREAK_AT_RISK');
  }
  return out;
}

/** Highest-priority trigger not already used today; RANDOM_REMINDER otherwise. */
export function pickTrigger(candidates: NotificationTrigger[], alreadySentToday: Set<string>, isRestDay: boolean): NotificationTrigger {
  const usable = candidates.filter((t) => !alreadySentToday.has(t) && !(isRestDay && GOAL_RELATED_TRIGGERS.includes(t)));
  usable.sort((a, b) => PROVISIONAL_TRIGGER_PRIORITY[b] - PROVISIONAL_TRIGGER_PRIORITY[a]);
  return usable[0] ?? 'RANDOM_REMINDER';
}
