import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Goal, GoalCycle, Prisma } from '@prisma/client';
import type { Period } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { GamificationService } from '../gamification/gamification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { dateToKey, eachDay, keyToDate, localDateKey, periodBounds, startOfLocalDay, type DateKey } from '../common/time';
import { cycleTargetFor } from './goal-rules';

export type Db = PrismaService | Prisma.TransactionClient;

/** JSON stored in GoalVersion.snapshot */
export interface GoalSnapshot {
  title: string;
  description: string | null;
  type: string;
  status: string;
  visibility: string;
  targetValue: number | null;
  unit: string | null;
  deadline: string | null;
  recurrencePeriod: Period | null;
  timesPerPeriod: number | null;
  restWeekdays: number[];
  limitedPackages: string[];
  checkpoints: { id: string; title: string; order: number }[];
}

export function snapshotOf(goal: Goal, checkpoints: { id: string; title: string; order: number }[]): GoalSnapshot {
  return {
    title: goal.title,
    description: goal.description,
    type: goal.type,
    status: goal.status,
    visibility: goal.visibility,
    targetValue: goal.targetValue,
    unit: goal.unit,
    deadline: goal.deadline ? goal.deadline.toISOString() : null,
    recurrencePeriod: goal.recurrencePeriod,
    timesPerPeriod: goal.timesPerPeriod,
    restWeekdays: goal.restWeekdays,
    limitedPackages: goal.limitedPackages,
    checkpoints: checkpoints.map((c) => ({ id: c.id, title: c.title, order: c.order })),
  };
}

export const goalPeriod = (g: Pick<Goal, 'recurrencePeriod'>): Period => (g.recurrencePeriod as Period | null) ?? 'DAY';

/**
 * GoalCycle management (spec §6, §19.1). Cycles are created lazily. A cycle's `target` is frozen when it is
 * created from the plan version valid at the period start – a later PATCH (e.g. lowering the target) applies
 * from the NEXT cycle only, so the current cycle cannot be retroactively "improved".
 */
@Injectable()
export class CyclesService {
  private readonly logger = new Logger(CyclesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
  ) {}

  /** Plan (GoalVersion snapshot) valid at the start of a period; falls back to the earliest version, then the live goal. */
  async planForPeriod(goal: Goal, startKey: DateKey, tz: string, db: Db = this.prisma): Promise<{ target: number; limitedPackages: string[] }> {
    const live = { target: cycleTargetFor(goal), limitedPackages: goal.limitedPackages };
    const at = startOfLocalDay(startKey, tz);
    const version =
      (await db.goalVersion.findFirst({ where: { goalId: goal.id, validFrom: { lte: at } }, orderBy: { version: 'desc' } })) ??
      (await db.goalVersion.findFirst({ where: { goalId: goal.id }, orderBy: { version: 'asc' } }));
    if (!version) return live;
    const snap = version.snapshot as unknown as GoalSnapshot;
    // a period-length change makes old snapshots incomparable → live plan (TODO(spec §19.1): versioning rules)
    if ((snap.recurrencePeriod ?? 'DAY') !== goalPeriod(goal) || snap.type !== goal.type) return live;
    return {
      target: cycleTargetFor({ type: goal.type, targetValue: snap.targetValue, timesPerPeriod: snap.timesPerPeriod }),
      limitedPackages: snap.limitedPackages ?? goal.limitedPackages,
    };
  }

  /** Get or create the cycle of `goal` containing local date `dayKey`. Race-safe (upsert on goalId+periodStart). */
  async ensureCycleFor(goal: Goal, dayKey: DateKey, tz: string, db: Db = this.prisma): Promise<GoalCycle> {
    const { start, end } = periodBounds(goalPeriod(goal), dayKey);
    const where = { goalId_periodStart: { goalId: goal.id, periodStart: keyToDate(start) } };
    const existing = await db.goalCycle.findUnique({ where });
    if (existing) return existing;
    const plan = await this.planForPeriod(goal, start, tz, db);
    return db.goalCycle.upsert({
      where,
      create: {
        goalId: goal.id,
        periodStart: keyToDate(start),
        periodEnd: keyToDate(end),
        target: plan.target,
        // limit goals can only be judged once screen-time data arrives (spec §19.3)
        dataComplete: goal.type !== 'SCREEN_TIME_LIMIT',
      },
      update: {},
    });
  }

  currentCycle(goal: Goal, tz: string, now: Date = clock.now(), db: Db = this.prisma): Promise<GoalCycle> {
    return this.ensureCycleFor(goal, localDateKey(now, tz), tz, db);
  }

  async findCurrentCycle(goal: Goal, tz: string, now: Date = clock.now()): Promise<GoalCycle | null> {
    const { start } = periodBounds(goalPeriod(goal), localDateKey(now, tz));
    return this.prisma.goalCycle.findUnique({ where: { goalId_periodStart: { goalId: goal.id, periodStart: keyToDate(start) } } });
  }

  /**
   * SCREEN_TIME_LIMIT cycles are judged only after their period ended: complete data and usage ≤ target
   * → completed + CYCLE_COMPLETED event. Incomplete data is never judged (spec §16/§19.3).
   */
  async finalizeLimitCycles(goal: Goal, tz: string, now: Date = clock.now()): Promise<void> {
    if (goal.type !== 'SCREEN_TIME_LIMIT') return;
    const { start } = periodBounds(goalPeriod(goal), localDateKey(now, tz));
    const due = await this.prisma.goalCycle.findMany({ where: { goalId: goal.id, completed: false, periodEnd: { lt: keyToDate(start) } } });
    for (const c of due) {
      if (!c.dataComplete || c.achieved > c.target) continue;
      const { count } = await this.prisma.goalCycle.updateMany({ where: { id: c.id, completed: false }, data: { completed: true } });
      if (count === 1) {
        await this.gamification
          .onEvent({ kind: 'CYCLE_COMPLETED', userId: goal.userId, goalId: goal.id, cycleId: c.id })
          .catch((e: unknown) => this.logger.warn(`gamification CYCLE_COMPLETED failed: ${String(e)}`));
      }
    }
  }

  /**
   * After a screen-time upload for local date `dayKey`: recompute every active SCREEN_TIME_LIMIT goal's cycle
   * containing that day (sum over all devices, packages from the plan valid at the cycle start), mark data
   * completeness and notify LIMIT_EXCEEDED once when the limit gets crossed.
   * TODO(spec §10): multi-device – usage is summed across devices; overlapping usage is not de-duplicated.
   */
  async syncScreenTimeLimitGoals(userId: string, dayKey: DateKey, tz: string, now: Date = clock.now()): Promise<void> {
    const goals = await this.prisma.goal.findMany({ where: { userId, type: 'SCREEN_TIME_LIMIT', status: 'ACTIVE', deletedAt: null } });
    const todayKey = localDateKey(now, tz);
    for (const goal of goals) {
      const cycle = await this.ensureCycleFor(goal, dayKey, tz);
      const startKey = dateToKey(cycle.periodStart);
      const endKey = dateToKey(cycle.periodEnd);
      const { limitedPackages } = await this.planForPeriod(goal, startKey, tz);
      const rows = await this.prisma.screenTimeDaily.findMany({
        where: { userId, packageName: { in: limitedPackages }, date: { gte: cycle.periodStart, lte: cycle.periodEnd } },
      });
      const achieved = Math.round((rows.reduce((s, r) => s + r.foregroundMs, 0) / 60_000) * 10) / 10;
      const lastDay = endKey < todayKey ? endKey : todayKey;
      const syncs = await this.prisma.screenTimeSync.findMany({
        where: { userId, date: { gte: cycle.periodStart, lte: keyToDate(lastDay) }, permissionGranted: true, complete: true },
      });
      const covered = new Set(syncs.map((s) => dateToKey(s.date)));
      const dataComplete = eachDay(startKey, lastDay).every((d) => covered.has(d));

      if (achieved !== cycle.achieved || dataComplete !== cycle.dataComplete) {
        await this.prisma.goalCycle.update({ where: { id: cycle.id }, data: { achieved, dataComplete } });
      }
      if (achieved !== cycle.achieved) {
        await this.prisma.progressEntry.create({
          data: {
            userId,
            goalId: goal.id,
            cycleId: cycle.id,
            kind: 'AUTO_SCREEN_TIME',
            value: achieved,
            clientOpId: `auto-st:${randomUUID()}`,
            occurredAt: now,
          },
        });
      }
      const coversToday = startKey <= todayKey && todayKey <= endKey;
      if (coversToday && cycle.achieved <= cycle.target && achieved > cycle.target) {
        await this.notifications
          .onUserEvent(userId, 'LIMIT_EXCEEDED', {
            goalId: goal.id,
            goalTitle: goal.title,
            packages: limitedPackages,
            usedMinutes: achieved,
            limitMinutes: cycle.target,
            dayKey: todayKey,
          })
          .catch((e: unknown) => this.logger.warn(`notifications LIMIT_EXCEEDED failed: ${String(e)}`));
      }
      await this.finalizeLimitCycles(goal, tz, now);
    }
  }
}
