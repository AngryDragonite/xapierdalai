import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { ActivityService } from '../social/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AchievementsService } from './achievements.service';
import { PROVISIONAL_GLOBAL_STREAK_MIN_DAY_PLAN_PERCENT, STREAK_MAX_GAP_LOOKBACK_DAYS } from './gamification.config';
import { breakStreak, parseHistory, registerPeriod, type StreakChange, type StreakState } from './streak.logic';
import {
  addDays,
  dayKey,
  dayRangeUtc,
  keyToDate,
  periodKey,
  previousPeriodKey,
  weekdayOfKey,
  type PeriodKind,
} from './time.util';

export type DayStatus = 'REST' | 'NEUTRAL' | 'MET' | 'MISSED';

interface StreakRow extends StreakState {
  id: string | null;
}

/**
 * Streaks (spec §13).
 * - Per goal: counted per goal period (DAY → day, WEEK → ISO week, MONTH → month). A period counts when its
 *   GoalCycle is completed, so "3×/tydzień" needs no daily activity. Rest days (RestDay rows for the goal or
 *   whole day, and goal.restWeekdays) are skipped for DAY goals – they never break a streak.
 * - Global (goalId = null): provisional definition, see PROVISIONAL_GLOBAL_STREAK_MIN_DAY_PLAN_PERCENT.
 * TODO(spec §13): weekly streak details, catch-up ("nadrabianie"), freezing, suspended goals, timezone change.
 */
@Injectable()
export class StreakService {
  private readonly logger = new Logger(StreakService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => ActivityService)) private readonly activity: ActivityService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    private readonly achievements: AchievementsService,
  ) {}

  // ───────────── persistence helpers

  private async load(userId: string, goalId: string | null): Promise<StreakRow> {
    // findFirst (not findUnique): compound unique with a nullable column cannot be addressed with null.
    const row = await this.prisma.streak.findFirst({ where: { userId, goalId } });
    if (!row) return { id: null, current: 0, longest: 0, lastPeriodKey: null, history: [] };
    return { id: row.id, current: row.current, longest: row.longest, lastPeriodKey: row.lastPeriodKey, history: parseHistory(row.history) };
  }

  private async save(userId: string, goalId: string | null, row: StreakRow, state: StreakState): Promise<void> {
    const data = { current: state.current, longest: state.longest, lastPeriodKey: state.lastPeriodKey, history: state.history as object[] };
    if (row.id) await this.prisma.streak.update({ where: { id: row.id }, data });
    else await this.prisma.streak.create({ data: { userId, goalId, ...data } });
  }

  async getStreak(userId: string, goalId: string | null): Promise<{ current: number; longest: number; history: StreakState['history'] }> {
    const s = await this.load(userId, goalId);
    return { current: s.current, longest: s.longest, history: s.history };
  }

  async listGoalStreaks(userId: string): Promise<{ goalId: string; current: number; longest: number }[]> {
    const rows = await this.prisma.streak.findMany({
      where: { userId, goalId: { not: null }, goal: { deletedAt: null } },
      select: { goalId: true, current: true, longest: true },
    });
    return rows.map((r) => ({ goalId: r.goalId as string, current: r.current, longest: r.longest }));
  }

  /** Side effects of a streak change: lost / record activity + notifications, streak achievements. */
  private async afterChange(userId: string, goalId: string | null, ch: StreakChange): Promise<string[]> {
    if (ch.lostLength > 0) await this.announceLost(userId, goalId, ch.lostLength);
    if (ch.recordSet) await this.activity.publish(userId, 'STREAK_RECORD', { streak: ch.state.current }, goalId ?? undefined);
    return ch.changed ? this.achievements.unlockAll(userId, this.achievements.streakCodes(ch.state.current)) : [];
  }

  private async announceLost(userId: string, goalId: string | null, length: number): Promise<void> {
    await this.activity.publish(userId, 'STREAK_LOST', { streak: length }, goalId ?? undefined);
    await this.notifications.onUserEvent(userId, 'STREAK_LOST', { streak: length, goalId, scope: goalId ? 'GOAL' : 'GLOBAL' });
  }

  // ───────────── rest days

  private async restInfo(userId: string, fromKey: string, toKey: string): Promise<{ wholeDays: Set<string>; goalDays: Set<string> }> {
    const rows = await this.prisma.restDay.findMany({
      where: { userId, date: { gte: keyToDate(fromKey), lte: keyToDate(toKey) } },
      select: { date: true, goalId: true },
    });
    const wholeDays = new Set<string>();
    const goalDays = new Set<string>();
    for (const r of rows) {
      const k = r.date.toISOString().slice(0, 10);
      if (r.goalId) goalDays.add(`${r.goalId}|${k}`);
      else wholeDays.add(k);
    }
    return { wholeDays, goalDays };
  }

  private isGoalRestDay(goal: { id: string; restWeekdays: number[] }, key: string, rest: { wholeDays: Set<string>; goalDays: Set<string> }): boolean {
    return rest.wholeDays.has(key) || rest.goalDays.has(`${goal.id}|${key}`) || goal.restWeekdays.includes(weekdayOfKey(key));
  }

  /** Most recent non-rest day ≤ key for the goal (bounded lookback). */
  private lastRequiredDay(goal: { id: string; restWeekdays: number[] }, key: string, rest: { wholeDays: Set<string>; goalDays: Set<string> }): string {
    let k = key;
    for (let i = 0; i < STREAK_MAX_GAP_LOOKBACK_DAYS && this.isGoalRestDay(goal, k, rest); i++) k = addDays(k, -1);
    return k;
  }

  // ───────────── per-goal streaks

  /**
   * Called on CYCLE_COMPLETED. Idempotent (same period twice = no change).
   * Returns the per-goal streak length after registration + achievements unlocked.
   */
  async onCycleCompleted(userId: string, goalId: string, cycleId: string): Promise<{ current: number; changed: boolean; achievements: string[] }> {
    const cycle = await this.prisma.goalCycle.findUnique({
      where: { id: cycleId },
      select: { periodStart: true, periodEnd: true, completed: true, goal: { select: { id: true, recurrencePeriod: true, restWeekdays: true } } },
    });
    if (!cycle || !cycle.completed) return { current: 0, changed: false, achievements: [] };
    const goal = cycle.goal;
    const period = (goal.recurrencePeriod as PeriodKind | null) ?? inferPeriod(cycle.periodStart, cycle.periodEnd);
    const startKey = cycle.periodStart.toISOString().slice(0, 10);
    const key = periodKey(startKey, period);

    const row = await this.load(userId, goalId);
    let continues: boolean;
    if (!row.lastPeriodKey) continues = false;
    else if (period === 'DAY') {
      const rest = await this.restInfo(userId, addDays(startKey, -STREAK_MAX_GAP_LOOKBACK_DAYS), startKey);
      const required = this.lastRequiredDay(goal, addDays(startKey, -1), rest);
      continues = row.lastPeriodKey >= required;
    } else {
      // TODO(spec §13): weeks/months consisting only of rest days are NOT skipped yet.
      continues = row.lastPeriodKey >= previousPeriodKey(startKey, period);
    }
    const ch = registerPeriod(row, key, continues);
    if (ch.changed) await this.save(userId, goalId, row, ch.state);
    const achievements = await this.afterChange(userId, goalId, ch);
    return { current: ch.state.current, changed: ch.changed, achievements };
  }

  // ───────────── global streak

  /** Evaluate one local day for the global streak (provisional definition – see config). */
  async evaluateDay(userId: string, key: string, tz: string): Promise<DayStatus> {
    const rest = await this.restInfo(userId, key, key);
    if (rest.wholeDays.has(key)) return 'REST';
    const { start, end } = dayRangeUtc(key, tz);
    const goals = await this.prisma.goal.findMany({
      where: { userId, deletedAt: null, status: 'ACTIVE', recurrencePeriod: 'DAY', createdAt: { lt: end } },
      select: { id: true, restWeekdays: true, cycles: { where: { periodStart: keyToDate(key) }, select: { completed: true } } },
    });
    const planned = goals.filter((g) => !this.isGoalRestDay(g, key, rest));
    if (planned.length > 0) {
      const done = planned.filter((g) => g.cycles.some((c) => c.completed)).length;
      return (done / planned.length) * 100 >= PROVISIONAL_GLOBAL_STREAK_MIN_DAY_PLAN_PERCENT ? 'MET' : 'MISSED';
    }
    const activity = await this.prisma.progressEntry.count({
      where: { userId, revertedAt: null, kind: { in: ['CHECKPOINT_DONE', 'VALUE_ADDED', 'GOAL_COMPLETED'] }, occurredAt: { gte: start, lt: end } },
    });
    return activity > 0 ? 'MET' : 'NEUTRAL';
  }

  /**
   * Count `key` into the global streak if that day is MET. Idempotent.
   * Gap days between the last counted day and `key` are re-evaluated (bounded): REST/NEUTRAL are skipped,
   * MET days are counted on the way (catch-up after cron downtime), a MISSED day breaks the run.
   */
  async registerGlobalDay(userId: string, key: string, tz: string, status?: DayStatus): Promise<string[]> {
    const s = status ?? (await this.evaluateDay(userId, key, tz));
    if (s !== 'MET') return [];
    const row = await this.load(userId, null);
    if (row.lastPeriodKey && key <= row.lastPeriodKey) return [];
    let state: StreakState = row;
    let continues = row.current > 0 && !!row.lastPeriodKey;
    const changes: StreakChange[] = [];
    if (continues && row.lastPeriodKey) {
      let k = addDays(row.lastPeriodKey, 1);
      for (let i = 0; k < key; i++, k = addDays(k, 1)) {
        if (i >= STREAK_MAX_GAP_LOOKBACK_DAYS) {
          continues = false;
          break;
        }
        const st = await this.evaluateDay(userId, k, tz);
        if (st === 'MISSED') {
          continues = false;
          break;
        }
        if (st === 'MET') {
          const ch = registerPeriod(state, k, true);
          state = ch.state;
          changes.push(ch);
        }
      }
    }
    const last = registerPeriod(state, key, continues);
    changes.push(last);
    await this.save(userId, null, row, last.state);
    const unlocked: string[] = [];
    for (const ch of changes) unlocked.push(...(await this.afterChange(userId, null, ch)));
    return unlocked;
  }

  /** On progress events: re-evaluate today for the global streak. */
  async onProgress(userId: string, tz: string, now = new Date()): Promise<string[]> {
    return this.registerGlobalDay(userId, dayKey(now, tz), tz);
  }

  // ───────────── daily close (cron) & at-risk

  /** Finalise the local day `closedKey` (normally "yesterday"): detect lost global + per-goal streaks. Idempotent. */
  async closeDay(userId: string, closedKey: string, tz: string): Promise<void> {
    // global
    const status = await this.evaluateDay(userId, closedKey, tz);
    if (status === 'MET') await this.registerGlobalDay(userId, closedKey, tz, status);
    else if (status === 'MISSED') {
      const g = await this.load(userId, null);
      if (g.current > 0 && (g.lastPeriodKey ?? '') < closedKey) {
        const b = breakStreak(g);
        await this.save(userId, null, g, b.state);
        await this.announceLost(userId, null, b.lostLength);
      }
    }

    // per goal
    const today = addDays(closedKey, 1);
    const streaks = await this.prisma.streak.findMany({
      where: { userId, goalId: { not: null }, current: { gt: 0 }, goal: { deletedAt: null, status: 'ACTIVE' } },
      select: { id: true, goalId: true, current: true, longest: true, lastPeriodKey: true, history: true, goal: { select: { id: true, recurrencePeriod: true, restWeekdays: true } } },
    });
    if (!streaks.length) return;
    const rest = await this.restInfo(userId, addDays(closedKey, -STREAK_MAX_GAP_LOOKBACK_DAYS), closedKey);
    for (const s of streaks) {
      if (!s.goal || !s.goalId) continue;
      const period = (s.goal.recurrencePeriod as PeriodKind | null) ?? 'DAY';
      // last CLOSED period that had to be completed
      const required = period === 'DAY' ? this.lastRequiredDay(s.goal, closedKey, rest) : previousPeriodKey(today, period);
      if ((s.lastPeriodKey ?? '') >= required) continue;
      const row: StreakRow = { id: s.id, current: s.current, longest: s.longest, lastPeriodKey: s.lastPeriodKey, history: parseHistory(s.history) };
      const b = breakStreak(row);
      await this.save(userId, s.goalId, row, b.state);
      await this.announceLost(userId, s.goalId, b.lostLength);
    }
  }

  /** Evening check: report streaks that will be lost if nothing happens today (one notification per user). */
  async checkAtRisk(userId: string, todayKey: string, tz: string): Promise<boolean> {
    const atRisk: { scope: 'GLOBAL' | 'GOAL'; goalId?: string; streak: number }[] = [];
    const global = await this.load(userId, null);
    if (global.current > 0 && global.lastPeriodKey !== todayKey) {
      const s = await this.evaluateDay(userId, todayKey, tz);
      if (s === 'MISSED') atRisk.push({ scope: 'GLOBAL', streak: global.current });
    }
    const streaks = await this.prisma.streak.findMany({
      where: { userId, goalId: { not: null }, current: { gt: 0 }, goal: { deletedAt: null, status: 'ACTIVE' } },
      select: { goalId: true, current: true, lastPeriodKey: true, goal: { select: { id: true, recurrencePeriod: true, restWeekdays: true } } },
    });
    if (streaks.length) {
      const rest = await this.restInfo(userId, todayKey, todayKey);
      const lastDayOfPeriod = (p: PeriodKind) =>
        p === 'DAY' || periodKey(addDays(todayKey, 1), p) !== periodKey(todayKey, p);
      for (const s of streaks) {
        if (!s.goal || !s.goalId) continue;
        const p = (s.goal.recurrencePeriod as PeriodKind | null) ?? 'DAY';
        if (s.lastPeriodKey === periodKey(todayKey, p)) continue;
        if (!lastDayOfPeriod(p)) continue;
        if (p === 'DAY' && this.isGoalRestDay(s.goal, todayKey, rest)) continue;
        atRisk.push({ scope: 'GOAL', goalId: s.goalId, streak: s.current });
      }
    }
    if (!atRisk.length) return false;
    const top = atRisk.reduce((a, b) => (b.streak > a.streak ? b : a));
    await this.notifications.onUserEvent(userId, 'STREAK_AT_RISK', { streak: top.streak, goalId: top.goalId ?? null, scope: top.scope, atRisk });
    return true;
  }
}

function inferPeriod(start: Date, end: Date): PeriodKind {
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  if (days <= 0) return 'DAY';
  if (days <= 7) return 'WEEK';
  return 'MONTH';
}
