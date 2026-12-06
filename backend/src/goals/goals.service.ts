import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import type { Checkpoint, Goal, GoalCycle, ProgressEntry } from '@prisma/client';
import type { GoalCycleDto, GoalDto, GoalStatus, GoalType, Period, ProgressEntryDto, ProgressEntryKind, Visibility } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { badRequest, conflict, notFound } from '../common/errors';
import { dateToKey, keyToDate, localDateKey, startOfLocalDay, weekdayOf } from '../common/time';
import { GamificationService } from '../gamification/gamification.service';
import { CyclesService, snapshotOf } from './cycles.service';
import { isCyclic, normalizePlan, validatePlan, type GoalPlan } from './goal-rules';
import { computeProgress } from './progress-calc';
import { buildTodayItems, planPercent, type TodayGoalInput, type TodayItem } from './today-plan';
import { PROVISIONAL_HISTORY_LIMIT, PROVISIONAL_MAX_ACTIVE_GOALS, PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL } from './goals.constants';
import { CreateGoalBody, UpdateGoalBody } from './dto/goal.dto';

export const DEFAULT_TIMEZONE = 'Europe/Warsaw';

export function toCycleDto(c: GoalCycle): GoalCycleDto {
  return {
    id: c.id,
    periodStart: dateToKey(c.periodStart),
    periodEnd: dateToKey(c.periodEnd),
    target: c.target,
    achieved: c.achieved,
    completed: c.completed,
  };
}

export function toEntryDto(e: ProgressEntry): ProgressEntryDto {
  return {
    id: e.id,
    kind: e.kind as ProgressEntryKind,
    value: e.value,
    checkpointId: e.checkpointId,
    occurredAt: e.occurredAt.toISOString(),
    reverted: e.revertedAt !== null,
  };
}

/** Allowed manual status transitions via PATCH. COMPLETED is reached only via /complete (spec §19.1 audit trail). */
const STATUS_TRANSITIONS: Record<GoalStatus, GoalStatus[]> = {
  ACTIVE: ['SUSPENDED', 'ARCHIVED'],
  SUSPENDED: ['ACTIVE', 'ARCHIVED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: ['ACTIVE'],
};

export interface TodayPlan {
  todayKey: string;
  items: TodayItem[];
  percent: number;
  isRestDay: boolean;
}

@Injectable()
export class GoalsService {
  private readonly logger = new Logger(GoalsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cycles: CyclesService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  async getTimezone(userId: string): Promise<string> {
    const s = await this.prisma.userSettings.findUnique({ where: { userId } });
    return s?.timezone ?? DEFAULT_TIMEZONE;
  }

  async loadGoal(userId: string, goalId: string): Promise<Goal> {
    const goal = await this.prisma.goal.findUnique({ where: { id: goalId } });
    if (!goal || goal.userId !== userId || goal.deletedAt) throw notFound('GOAL_NOT_FOUND', 'Goal not found');
    return goal;
  }

  private activeCheckpoints(goalIds: string[]): Promise<Checkpoint[]> {
    if (!goalIds.length) return Promise.resolve([]);
    return this.prisma.checkpoint.findMany({ where: { goalId: { in: goalIds }, deletedAt: null }, orderBy: { order: 'asc' } });
  }

  // ───────────────────────── reads

  async list(userId: string, status?: GoalStatus): Promise<GoalDto[]> {
    const goals = await this.prisma.goal.findMany({
      where: { userId, deletedAt: null, ...(status ? { status } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    return this.toDtos(userId, goals);
  }

  async getOne(userId: string, goalId: string): Promise<GoalDto> {
    const goal = await this.loadGoal(userId, goalId);
    return (await this.toDtos(userId, [goal]))[0];
  }

  async toDtos(userId: string, goals: Goal[], tz?: string, now: Date = clock.now()): Promise<GoalDto[]> {
    if (!goals.length) return [];
    const zone = tz ?? (await this.getTimezone(userId));
    const checkpoints = await this.activeCheckpoints(goals.map((g) => g.id));
    const quantIds = goals.filter((g) => g.type === 'QUANTITATIVE' && !isCyclic(g)).map((g) => g.id);
    const valueEntries = quantIds.length
      ? await this.prisma.progressEntry.findMany({ where: { goalId: { in: quantIds }, kind: 'VALUE_ADDED', revertedAt: null } })
      : [];

    return Promise.all(
      goals.map(async (g) => {
        let cycle: GoalCycle | null = null;
        if (isCyclic(g)) {
          if (g.status === 'ACTIVE') {
            await this.cycles.finalizeLimitCycles(g, zone, now);
            cycle = await this.cycles.currentCycle(g, zone, now);
          } else {
            cycle = await this.cycles.findCurrentCycle(g, zone, now);
          }
        }
        const cps = checkpoints.filter((c) => c.goalId === g.id);
        const total = valueEntries.filter((e) => e.goalId === g.id).reduce((s, e) => s + (e.value ?? 0), 0);
        const streak = await this.gamification.getGoalStreak(userId, g.id);
        return this.toGoalDto(g, cps, cycle, total, streak);
      }),
    );
  }

  toGoalDto(g: Goal, cps: Checkpoint[], cycle: GoalCycle | null, totalValue: number, streak: { current: number; longest: number }): GoalDto {
    const cyclic = isCyclic(g);
    return {
      id: g.id,
      title: g.title,
      description: g.description,
      type: g.type as GoalType,
      status: g.status as GoalStatus,
      visibility: g.visibility as Visibility,
      targetValue: g.targetValue,
      unit: g.unit,
      deadline: g.deadline ? g.deadline.toISOString() : null,
      recurrence: g.recurrencePeriod ? { period: g.recurrencePeriod as Period, timesPerPeriod: g.timesPerPeriod ?? 1 } : null,
      restWeekdays: g.restWeekdays,
      limitedPackages: g.limitedPackages,
      checkpoints: cps.map((c) => ({ id: c.id, title: c.title, order: c.order, completedAt: c.completedAt ? c.completedAt.toISOString() : null })),
      currentCycle: cycle ? toCycleDto(cycle) : null,
      progress: computeProgress({
        type: g.type as GoalType,
        status: g.status as GoalStatus,
        cyclic,
        targetValue: g.targetValue,
        checkpoints: cps,
        cycle,
        totalValue,
      }),
      streak,
      version: g.version,
      createdAt: g.createdAt.toISOString(),
    };
  }

  async history(userId: string, goalId: string): Promise<{ entries: ProgressEntryDto[]; cycles: GoalCycleDto[] }> {
    await this.loadGoal(userId, goalId);
    const [entries, cycles] = await Promise.all([
      this.prisma.progressEntry.findMany({ where: { goalId }, orderBy: { occurredAt: 'desc' }, take: PROVISIONAL_HISTORY_LIMIT }),
      this.prisma.goalCycle.findMany({ where: { goalId }, orderBy: { periodStart: 'desc' } }),
    ]);
    return { entries: entries.map(toEntryDto), cycles: cycles.map(toCycleDto) };
  }

  // ───────────────────────── writes

  private planFrom(goal: Partial<Goal> & { type: GoalType }, checkpointCount: number): GoalPlan {
    return {
      type: goal.type,
      targetValue: goal.targetValue ?? null,
      unit: goal.unit ?? null,
      recurrencePeriod: (goal.recurrencePeriod as Period | null | undefined) ?? null,
      timesPerPeriod: goal.timesPerPeriod ?? null,
      limitedPackages: goal.limitedPackages ?? [],
      restWeekdays: goal.restWeekdays ?? [],
      checkpointCount,
    };
  }

  private assertValid(plan: GoalPlan): GoalPlan {
    const normalized = normalizePlan(plan);
    const errors = validatePlan(normalized);
    if (errors.length) throw badRequest('VALIDATION_FAILED', errors.join('; '));
    return normalized;
  }

  private async assertActiveGoalCapacity(userId: string) {
    const active = await this.prisma.goal.count({ where: { userId, status: 'ACTIVE', deletedAt: null } });
    if (active >= PROVISIONAL_MAX_ACTIVE_GOALS) {
      throw conflict('ACTIVE_GOAL_LIMIT_REACHED', `At most ${PROVISIONAL_MAX_ACTIVE_GOALS} active goals are allowed`);
    }
  }

  async create(userId: string, body: CreateGoalBody): Promise<GoalDto> {
    await this.assertActiveGoalCapacity(userId);
    const checkpointTitles = (body.checkpoints ?? []).map((c) => c.title.trim());
    const plan = this.assertValid({
      type: body.type,
      targetValue: body.targetValue ?? null,
      unit: body.unit?.trim() ?? null,
      recurrencePeriod: body.recurrence?.period ?? null,
      timesPerPeriod: body.recurrence?.timesPerPeriod ?? null,
      limitedPackages: body.limitedPackages ?? [],
      restWeekdays: body.restWeekdays ?? [],
      checkpointCount: checkpointTitles.length,
    });

    const goal = await this.prisma.$transaction(async (tx) => {
      const g = await tx.goal.create({
        data: {
          userId,
          title: body.title.trim(),
          description: body.description ?? null,
          type: plan.type,
          visibility: body.visibility ?? 'PERCENT_ONLY',
          targetValue: plan.targetValue,
          unit: plan.unit,
          deadline: body.deadline ? new Date(body.deadline) : null,
          recurrencePeriod: plan.recurrencePeriod,
          timesPerPeriod: plan.timesPerPeriod,
          restWeekdays: plan.restWeekdays,
          limitedPackages: plan.limitedPackages,
          version: 1,
          createdAt: clock.now(),
        },
      });
      const cps: Checkpoint[] = [];
      for (const [i, title] of checkpointTitles.entries()) cps.push(await tx.checkpoint.create({ data: { goalId: g.id, title, order: i } }));
      await tx.goalVersion.create({ data: { goalId: g.id, version: 1, snapshot: snapshotOf(g, cps) as object, validFrom: g.createdAt } });
      return g;
    });

    await this.gamification
      .onEvent({ kind: 'GOAL_CREATED', userId, goalId: goal.id })
      .catch((e: unknown) => this.logger.warn(`gamification GOAL_CREATED failed: ${String(e)}`));
    return this.getOne(userId, goal.id);
  }

  /**
   * Every PATCH bumps `version` and writes a GoalVersion snapshot (spec §19.1). The CURRENT cycle keeps the
   * target it was created with – new target/times apply from the next cycle.
   * TODO(spec §6): changing the goal type is not allowed (undecided); changing recurrence period starts a new cycle immediately.
   */
  async update(userId: string, goalId: string, body: UpdateGoalBody): Promise<GoalDto> {
    const goal = await this.loadGoal(userId, goalId);
    if (body.type !== undefined && body.type !== goal.type) throw badRequest('GOAL_TYPE_IMMUTABLE', 'Goal type cannot be changed');

    const current = await this.activeCheckpoints([goal.id]);
    const nextCheckpointCount = body.checkpoints ? body.checkpoints.length : current.length;
    const plan = this.assertValid(
      this.planFrom(
        {
          ...goal,
          type: goal.type as GoalType,
          targetValue: body.targetValue !== undefined ? body.targetValue : goal.targetValue,
          unit: body.unit !== undefined ? body.unit.trim() : goal.unit,
          recurrencePeriod: body.recurrence ? body.recurrence.period : goal.recurrencePeriod,
          timesPerPeriod: body.recurrence ? body.recurrence.timesPerPeriod : goal.timesPerPeriod,
          limitedPackages: body.limitedPackages ?? goal.limitedPackages,
          restWeekdays: body.restWeekdays ?? goal.restWeekdays,
        },
        nextCheckpointCount,
      ),
    );

    if (body.status !== undefined && body.status !== goal.status) {
      const allowed = STATUS_TRANSITIONS[goal.status as GoalStatus];
      if (body.status === 'COMPLETED') throw badRequest('USE_COMPLETE_ENDPOINT', 'Use POST /goals/:id/complete to complete a goal');
      if (goal.status === 'COMPLETED' && body.status === 'ACTIVE') throw badRequest('USE_UNCOMPLETE_ENDPOINT', 'Use POST /goals/:id/uncomplete to reopen a goal');
      if (!allowed.includes(body.status)) throw badRequest('INVALID_STATUS_TRANSITION', `Cannot change status ${goal.status} → ${body.status}`);
      if (body.status === 'ACTIVE') await this.assertActiveGoalCapacity(userId);
    }

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.goal.update({
        where: { id: goal.id },
        data: {
          title: body.title?.trim(),
          description: body.description,
          visibility: body.visibility,
          targetValue: plan.targetValue,
          unit: plan.unit,
          deadline: body.deadline !== undefined ? new Date(body.deadline) : undefined,
          recurrencePeriod: plan.recurrencePeriod,
          timesPerPeriod: plan.timesPerPeriod,
          restWeekdays: plan.restWeekdays,
          limitedPackages: plan.limitedPackages,
          status: body.status,
          version: { increment: 1 },
        },
      });
      let cps = current;
      if (body.checkpoints) {
        cps = [];
        for (const [i, input] of body.checkpoints.entries()) {
          const existing = current[i];
          cps.push(
            existing
              ? await tx.checkpoint.update({ where: { id: existing.id }, data: { title: input.title.trim(), order: i } })
              : await tx.checkpoint.create({ data: { goalId: goal.id, title: input.title.trim(), order: i } }),
          );
        }
        const removed = current.slice(body.checkpoints.length).map((c) => c.id);
        if (removed.length) await tx.checkpoint.updateMany({ where: { id: { in: removed } }, data: { deletedAt: clock.now() } });
      }
      await tx.goalVersion.create({
        data: { goalId: goal.id, version: updated.version, snapshot: snapshotOf(updated, cps) as object, validFrom: clock.now() },
      });
    });
    return this.getOne(userId, goal.id);
  }

  /** Soft delete – history, cycles and ranking data survive (spec §19.1). */
  async remove(userId: string, goalId: string): Promise<void> {
    const goal = await this.loadGoal(userId, goalId);
    const { count } = await this.prisma.goal.updateMany({ where: { id: goal.id, deletedAt: null }, data: { deletedAt: clock.now() } });
    if (count !== 1) throw notFound('GOAL_NOT_FOUND', 'Goal not found');
    await this.gamification
      .onEvent({ kind: 'GOAL_DELETED', userId, goalId })
      .catch((e: unknown) => this.logger.warn(`gamification GOAL_DELETED failed: ${String(e)}`));
  }

  /** Adding a checkpoint changes the plan → version bump + snapshot. */
  async addCheckpoint(userId: string, goalId: string, title: string): Promise<GoalDto> {
    const goal = await this.loadGoal(userId, goalId);
    if (isCyclic(goal)) throw badRequest('CHECKPOINTS_NOT_SUPPORTED', 'Checkpoints are only allowed for ONE_TIME and non-periodic QUANTITATIVE goals');
    if (goal.status !== 'ACTIVE') throw conflict('GOAL_NOT_ACTIVE', 'Goal is not active');
    const current = await this.activeCheckpoints([goal.id]);
    if (current.length >= PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL) {
      throw conflict('CHECKPOINT_LIMIT_REACHED', `At most ${PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL} checkpoints per goal`);
    }
    const order = current.length ? Math.max(...current.map((c) => c.order)) + 1 : 0;
    await this.prisma.$transaction(async (tx) => {
      const cp = await tx.checkpoint.create({ data: { goalId, title: title.trim(), order } });
      const updated = await tx.goal.update({ where: { id: goalId }, data: { version: { increment: 1 } } });
      await tx.goalVersion.create({
        data: { goalId, version: updated.version, snapshot: snapshotOf(updated, [...current, cp]) as object, validFrom: clock.now() },
      });
    });
    return this.getOne(userId, goalId);
  }

  // ───────────────────────── today's plan (dashboard, DAY_PLAN_DONE)

  async getTodayPlan(userId: string, tz?: string, now: Date = clock.now()): Promise<TodayPlan> {
    const zone = tz ?? (await this.getTimezone(userId));
    const todayKey = localDateKey(now, zone);
    const dayStart = startOfLocalDay(todayKey, zone);
    const goals = await this.prisma.goal.findMany({ where: { userId, deletedAt: null, status: { in: ['ACTIVE', 'COMPLETED'] } } });
    const restDays = await this.prisma.restDay.findMany({ where: { userId, date: keyToDate(todayKey) } });
    const restAll = restDays.some((r) => r.goalId === null);
    const restGoalIds = new Set(restDays.filter((r) => r.goalId).map((r) => r.goalId as string));
    const ctx = { todayKey, weekday: weekdayOf(todayKey), dayStart, restAll, restGoalIds };
    if (!goals.length) return { todayKey, items: [], percent: 0, isRestDay: restAll };

    const ids = goals.map((g) => g.id);
    const today = keyToDate(todayKey);
    const [checkpoints, cycles, entries] = await Promise.all([
      this.activeCheckpoints(ids),
      this.prisma.goalCycle.findMany({ where: { goalId: { in: ids }, periodStart: { lte: today }, periodEnd: { gte: today } } }),
      this.prisma.progressEntry.findMany({
        where: { userId, occurredAt: { gte: dayStart }, revertedAt: null, kind: { in: ['VALUE_ADDED', 'GOAL_COMPLETED', 'CHECKPOINT_DONE'] } },
      }),
    ]);
    const progressed = new Set(entries.map((e) => e.goalId));
    const inputs: TodayGoalInput[] = goals.map((g) => ({
      id: g.id,
      title: g.title,
      type: g.type as GoalType,
      status: g.status as GoalStatus,
      cyclic: isCyclic(g),
      recurrencePeriod: g.recurrencePeriod as Period | null,
      restWeekdays: g.restWeekdays,
      deadlineKey: g.deadline ? localDateKey(g.deadline, zone) : null,
      completedToday: g.completedAt !== null && g.completedAt >= dayStart,
      checkpoints: checkpoints.filter((c) => c.goalId === g.id),
      cycleCompleted: cycles.some((c) => c.goalId === g.id && c.completed),
      progressedToday: progressed.has(g.id),
    }));
    const items = buildTodayItems(inputs, ctx);
    return { todayKey, items, percent: planPercent(items), isRestDay: restAll };
  }
}
