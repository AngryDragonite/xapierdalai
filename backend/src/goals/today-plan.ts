import type { DashboardDto, GoalStatus, GoalType, Period } from '../shared';
import { addDays, type DateKey } from '../common/time';
import { PROVISIONAL_UPCOMING_DEADLINE_DAYS } from './goals.constants';

export type TodayItem = DashboardDto['todayItems'][number];

export interface TodayGoalInput {
  id: string;
  title: string;
  type: GoalType;
  status: GoalStatus;
  cyclic: boolean;
  recurrencePeriod: Period | null;
  restWeekdays: number[];
  deadlineKey: DateKey | null;
  completedToday: boolean;
  /** non-deleted checkpoints sorted by order */
  checkpoints: { id: string; title: string; completedAt: Date | null }[];
  cycleCompleted: boolean;
  /** any non-reverted positive progress entry today */
  progressedToday: boolean;
}

export interface TodayContext {
  todayKey: DateKey;
  weekday: number;
  dayStart: Date;
  /** RestDay with goalId=null today */
  restAll: boolean;
  restGoalIds: Set<string>;
}

export function isGoalRestingToday(g: Pick<TodayGoalInput, 'id' | 'restWeekdays'>, ctx: TodayContext): boolean {
  return ctx.restAll || ctx.restGoalIds.has(g.id) || g.restWeekdays.includes(ctx.weekday);
}

/**
 * Items making up "today's plan" (spec §5.1).
 * TODO(spec §5.1): definition of "today's plan" undecided. Provisional rules:
 *  - rest day / resting goal → excluded; SCREEN_TIME_LIMIT → excluded (shown as limits);
 *  - cyclic goals → one item, done when the cycle is completed (WEEK/MONTH: or progressed today);
 *  - ONE_TIME / non-periodic QUANTITATIVE with checkpoints → checkpoints done today + the next open checkpoint;
 *  - without checkpoints → included when completed today, progressed today (QUANTITATIVE) or deadline within
 *    PROVISIONAL_UPCOMING_DEADLINE_DAYS.
 */
export function buildTodayItems(goals: TodayGoalInput[], ctx: TodayContext): TodayItem[] {
  const items: TodayItem[] = [];
  for (const g of goals) {
    if (g.type === 'SCREEN_TIME_LIMIT') continue;
    if (isGoalRestingToday(g, ctx)) continue;
    if (g.status !== 'ACTIVE' && !(g.status === 'COMPLETED' && g.completedToday)) continue;

    if (g.cyclic) {
      const done = g.cycleCompleted || (g.recurrencePeriod !== 'DAY' && g.progressedToday);
      items.push({ goalId: g.id, title: g.title, checkpointId: null, done });
      continue;
    }
    if (g.checkpoints.length) {
      for (const c of g.checkpoints) if (c.completedAt && c.completedAt >= ctx.dayStart) items.push({ goalId: g.id, title: c.title, checkpointId: c.id, done: true });
      const next = g.status === 'ACTIVE' ? g.checkpoints.find((c) => !c.completedAt) : undefined;
      if (next) items.push({ goalId: g.id, title: next.title, checkpointId: next.id, done: false });
      continue;
    }
    if (g.completedToday) {
      items.push({ goalId: g.id, title: g.title, checkpointId: null, done: true });
      continue;
    }
    const deadlineSoon = g.deadlineKey !== null && g.deadlineKey <= addDays(ctx.todayKey, PROVISIONAL_UPCOMING_DEADLINE_DAYS);
    if (g.type === 'QUANTITATIVE' && g.progressedToday) items.push({ goalId: g.id, title: g.title, checkpointId: null, done: true });
    else if (deadlineSoon) items.push({ goalId: g.id, title: g.title, checkpointId: null, done: false });
  }
  return items;
}

/** 0..100, integer. Empty plan = 0. */
export function planPercent(items: TodayItem[]): number {
  if (!items.length) return 0;
  return Math.round((items.filter((i) => i.done).length / items.length) * 100);
}
