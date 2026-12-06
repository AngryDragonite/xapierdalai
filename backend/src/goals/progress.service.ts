import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import type { Goal, Prisma, ProgressEntry, ProgressEntryKind } from '@prisma/client';
import type { ActivityType, NotificationTrigger, ProgressResultDto, RewardsDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { badRequest, conflict, notFound } from '../common/errors';
import { isUniqueViolation } from '../common/prisma-errors';
import { localDateKey, startOfLocalDay } from '../common/time';
import { EMPTY_REWARDS, GamificationService, type GamificationEvent } from '../gamification/gamification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ActivityService } from '../social/activity.service';
import { CyclesService } from './cycles.service';
import { GoalsService } from './goals.service';
import { dailyCapForUnit, isCyclic } from './goal-rules';
import { PROVISIONAL_CLIENT_CLOCK_SKEW_ANOMALY_MS, PROVISIONAL_MAX_VALUE_PER_OP } from './goals.constants';
import { AddProgressBody, ProgressOpBody } from './dto/progress.dto';

type Tx = Prisma.TransactionClient;

interface OpContext {
  tx: Tx;
  goal: Goal;
  userId: string;
  tz: string;
  now: Date;
  op: ProgressOpBody;
  clientTs: Date | null;
}

interface OpOutcome {
  events: GamificationEvent[];
  activities: { type: ActivityType }[];
  notifications: { trigger: NotificationTrigger; facts: Record<string, unknown> }[];
  /** a "done"-type op → check whether today's plan just reached 100 % */
  checkDayPlan: boolean;
}

export function mergeRewards(list: RewardsDto[]): RewardsDto {
  return list.reduce<RewardsDto>(
    (acc, r) => ({
      xpGained: acc.xpGained + r.xpGained,
      xpCapped: acc.xpCapped || r.xpCapped,
      leveledUp: acc.leveledUp || r.leveledUp,
      newLevel: r.newLevel ?? acc.newLevel,
      newRank: r.newRank ?? acc.newRank,
      achievementsUnlocked: [...acc.achievementsUnlocked, ...r.achievementsUnlocked],
      legendaryPraise: acc.legendaryPraise ?? r.legendaryPraise,
    }),
    { ...EMPTY_REWARDS, achievementsUnlocked: [] },
  );
}

/** Thrown inside a transaction to abort it; converted to the original error outside. */
class Abort extends Error {
  constructor(readonly inner: Error) {
    super(inner.message);
  }
}

/**
 * Progress mutations (spec §6, §19.1, §19.2, §23): append-only ProgressEntry log, idempotent per clientOpId
 * (@@unique([userId, clientOpId]) + IdempotencyRecord with the original response), undo = new entry + revertedAt.
 * Side effects (gamification, activity feed, notifications) run AFTER commit.
 *
 * Gamification semantics of GOAL_COMPLETED / GOAL_UNCOMPLETED: for RECURRING goals they mean ONE occurrence
 * inside a cycle (the ProgressEntry has cycleId set); for ONE_TIME / non-periodic QUANTITATIVE they mean the
 * whole goal (cycleId null). CYCLE_COMPLETED is emitted when a cycle reaches its target.
 */
@Injectable()
export class ProgressService {
  private readonly logger = new Logger(ProgressService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly goals: GoalsService,
    private readonly cycles: CyclesService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => ActivityService)) private readonly activity: ActivityService,
  ) {}

  // ───────────────────────── public ops

  completeCheckpoint(userId: string, goalId: string, checkpointId: string, op: ProgressOpBody) {
    return this.run(userId, goalId, op, `checkpoint.complete:${goalId}:${checkpointId}`, async (c) => {
      this.requireActive(c.goal);
      const cp = await c.tx.checkpoint.findFirst({ where: { id: checkpointId, goalId, deletedAt: null } });
      if (!cp) throw notFound('CHECKPOINT_NOT_FOUND', 'Checkpoint not found');
      if (cp.completedAt) throw conflict('CHECKPOINT_ALREADY_COMPLETED', 'Checkpoint is already completed');
      const entry = await this.entry(c, 'CHECKPOINT_DONE', { checkpointId });
      const { count } = await c.tx.checkpoint.updateMany({ where: { id: cp.id, completedAt: null }, data: { completedAt: c.now } });
      if (count !== 1) throw new Abort(conflict('CHECKPOINT_ALREADY_COMPLETED', 'Checkpoint is already completed'));
      return {
        events: [{ kind: 'CHECKPOINT_DONE', userId, goalId, checkpointId, progressEntryId: entry.id }],
        activities: [{ type: 'TASK_DONE' }],
        notifications: [{ trigger: 'TASK_DONE', facts: { goalId, checkpointId, goalTitle: c.goal.title, checkpointTitle: cp.title } }],
        checkDayPlan: true,
      };
    });
  }

  uncompleteCheckpoint(userId: string, goalId: string, checkpointId: string, op: ProgressOpBody) {
    return this.run(userId, goalId, op, `checkpoint.uncomplete:${goalId}:${checkpointId}`, async (c) => {
      this.requireActive(c.goal);
      const cp = await c.tx.checkpoint.findFirst({ where: { id: checkpointId, goalId, deletedAt: null } });
      if (!cp) throw notFound('CHECKPOINT_NOT_FOUND', 'Checkpoint not found');
      if (!cp.completedAt) throw conflict('CHECKPOINT_NOT_COMPLETED', 'Checkpoint is not completed');
      const original = await c.tx.progressEntry.findFirst({
        where: { goalId, checkpointId, kind: 'CHECKPOINT_DONE', revertedAt: null },
        orderBy: { occurredAt: 'desc' },
      });
      if (!original) throw conflict('NOTHING_TO_UNDO', 'No completion to undo');
      const entry = await this.entry(c, 'CHECKPOINT_UNDONE', { checkpointId });
      await this.revert(c, original);
      await c.tx.checkpoint.update({ where: { id: cp.id }, data: { completedAt: null } });
      return {
        events: [{ kind: 'CHECKPOINT_UNDONE', userId, goalId, checkpointId, progressEntryId: entry.id, revertsEntryId: original.id }],
        activities: [],
        notifications: [],
        checkDayPlan: false,
      };
    });
  }

  addProgress(userId: string, goalId: string, body: AddProgressBody) {
    return this.run(
      userId,
      goalId,
      body,
      `progress.add:${goalId}`,
      async (c) => {
        this.requireActive(c.goal);
        const out: OpOutcome = { events: [], activities: [], notifications: [], checkDayPlan: true };
        if (isCyclic(c.goal)) {
          const cycle = await this.cycles.currentCycle(c.goal, c.tz, c.now, c.tx);
          const entry = await this.entry(c, 'VALUE_ADDED', { value: body.value, cycleId: cycle.id });
          out.events.push({ kind: 'VALUE_ADDED', userId, goalId, value: body.value, progressEntryId: entry.id });
          const updated = await c.tx.goalCycle.update({ where: { id: cycle.id }, data: { achieved: { increment: body.value } } });
          await this.maybeCompleteCycle(c, updated, out);
        } else {
          const entry = await this.entry(c, 'VALUE_ADDED', { value: body.value });
          out.events.push({ kind: 'VALUE_ADDED', userId, goalId, value: body.value, progressEntryId: entry.id });
          const total = (await c.tx.progressEntry.findMany({ where: { goalId, kind: 'VALUE_ADDED', revertedAt: null } })).reduce((s, e) => s + (e.value ?? 0), 0);
          if (c.goal.targetValue !== null && total >= c.goal.targetValue) {
            // reaching the target of a non-periodic QUANTITATIVE goal completes it (derived, idempotent op id)
            await this.completeWholeGoal(c, out, `${c.op.clientOpId}:auto-complete`);
          }
        }
        return out;
      },
      () => this.validateValue(userId, goalId, body),
    );
  }

  completeGoal(userId: string, goalId: string, op: ProgressOpBody) {
    return this.run(userId, goalId, op, `goal.complete:${goalId}`, async (c) => {
      this.requireActive(c.goal);
      const out: OpOutcome = { events: [], activities: [], notifications: [], checkDayPlan: true };
      if (c.goal.type === 'RECURRING') {
        const cycle = await this.cycles.currentCycle(c.goal, c.tz, c.now, c.tx);
        if (cycle.achieved >= cycle.target) throw conflict('CYCLE_ALREADY_COMPLETED', 'This period is already completed');
        const entry = await this.entry(c, 'GOAL_COMPLETED', { value: 1, cycleId: cycle.id });
        out.events.push({ kind: 'GOAL_COMPLETED', userId, goalId, progressEntryId: entry.id });
        const updated = await c.tx.goalCycle.update({ where: { id: cycle.id }, data: { achieved: { increment: 1 } } });
        if (!(await this.maybeCompleteCycle(c, updated, out))) {
          out.activities.push({ type: 'TASK_DONE' });
          out.notifications.push({ trigger: 'TASK_DONE', facts: { goalId, goalTitle: c.goal.title } });
        }
        return out;
      }
      if (isCyclic(c.goal)) throw badRequest('OPERATION_NOT_SUPPORTED', `Goal type ${c.goal.type} is completed by progress, not manually`);
      await this.completeWholeGoal(c, out, c.op.clientOpId);
      return out;
    });
  }

  uncompleteGoal(userId: string, goalId: string, op: ProgressOpBody) {
    return this.run(userId, goalId, op, `goal.uncomplete:${goalId}`, async (c) => {
      const out: OpOutcome = { events: [], activities: [], notifications: [], checkDayPlan: false };
      if (c.goal.type === 'RECURRING') {
        this.requireActive(c.goal);
        const cycle = await this.cycles.currentCycle(c.goal, c.tz, c.now, c.tx);
        const original = await c.tx.progressEntry.findFirst({
          where: { goalId, cycleId: cycle.id, kind: 'GOAL_COMPLETED', revertedAt: null },
          orderBy: { occurredAt: 'desc' },
        });
        if (!original) throw conflict('NOTHING_TO_UNDO', 'Nothing to undo in the current period');
        const entry = await this.entry(c, 'GOAL_UNCOMPLETED', { value: 1, cycleId: cycle.id });
        await this.revert(c, original);
        const achieved = Math.max(0, cycle.achieved - 1);
        await c.tx.goalCycle.update({ where: { id: cycle.id }, data: { achieved, completed: achieved >= cycle.target && cycle.completed } });
        out.events.push({ kind: 'GOAL_UNCOMPLETED', userId, goalId, progressEntryId: entry.id, revertsEntryId: original.id });
        return out;
      }
      if (isCyclic(c.goal)) throw badRequest('OPERATION_NOT_SUPPORTED', `Goal type ${c.goal.type} cannot be uncompleted manually`);
      if (c.goal.status !== 'COMPLETED') throw conflict('GOAL_NOT_COMPLETED', 'Goal is not completed');
      const original = await c.tx.progressEntry.findFirst({
        where: { goalId, cycleId: null, kind: 'GOAL_COMPLETED', revertedAt: null },
        orderBy: { occurredAt: 'desc' },
      });
      if (!original) throw conflict('NOTHING_TO_UNDO', 'No completion to undo');
      const entry = await this.entry(c, 'GOAL_UNCOMPLETED');
      await this.revert(c, original);
      const { count } = await c.tx.goal.updateMany({ where: { id: goalId, status: 'COMPLETED' }, data: { status: 'ACTIVE', completedAt: null } });
      if (count !== 1) throw new Abort(conflict('GOAL_NOT_COMPLETED', 'Goal is not completed'));
      out.events.push({ kind: 'GOAL_UNCOMPLETED', userId, goalId, progressEntryId: entry.id, revertsEntryId: original.id });
      return out;
    });
  }

  // ───────────────────────── internals

  private requireActive(goal: Goal) {
    if (goal.status !== 'ACTIVE') throw conflict('GOAL_NOT_ACTIVE', `Goal is ${goal.status.toLowerCase()}`);
  }

  private entry(c: OpContext, kind: ProgressEntryKind, extra: { value?: number; checkpointId?: string; cycleId?: string } = {}, clientOpId = c.op.clientOpId) {
    return c.tx.progressEntry.create({
      data: {
        userId: c.userId,
        goalId: c.goal.id,
        kind,
        value: extra.value ?? null,
        checkpointId: extra.checkpointId ?? null,
        cycleId: extra.cycleId ?? null,
        clientOpId,
        clientTimestamp: c.clientTs,
        occurredAt: c.now,
      },
    });
  }

  private async revert(c: OpContext, original: ProgressEntry) {
    const { count } = await c.tx.progressEntry.updateMany({ where: { id: original.id, revertedAt: null }, data: { revertedAt: c.now } });
    if (count !== 1) throw new Abort(conflict('NOTHING_TO_UNDO', 'Already undone'));
  }

  private async maybeCompleteCycle(c: OpContext, cycle: { id: string; achieved: number; target: number; completed: boolean }, out: OpOutcome): Promise<boolean> {
    if (cycle.completed || cycle.achieved < cycle.target) return false;
    const { count } = await c.tx.goalCycle.updateMany({ where: { id: cycle.id, completed: false }, data: { completed: true } });
    if (count !== 1) return false;
    out.events.push({ kind: 'CYCLE_COMPLETED', userId: c.userId, goalId: c.goal.id, cycleId: cycle.id });
    out.activities.push({ type: 'TASK_DONE' });
    out.notifications.push({ trigger: 'TASK_DONE', facts: { goalId: c.goal.id, goalTitle: c.goal.title, cycleCompleted: true } });
    return true;
  }

  private async completeWholeGoal(c: OpContext, out: OpOutcome, clientOpId: string) {
    const { count } = await c.tx.goal.updateMany({ where: { id: c.goal.id, status: 'ACTIVE' }, data: { status: 'COMPLETED', completedAt: c.now } });
    if (count !== 1) throw new Abort(conflict('GOAL_NOT_ACTIVE', 'Goal is not active'));
    const entry = await this.entry(c, 'GOAL_COMPLETED', {}, clientOpId);
    out.events.push({ kind: 'GOAL_COMPLETED', userId: c.userId, goalId: c.goal.id, progressEntryId: entry.id });
    out.activities.push({ type: 'LONG_GOAL_DONE' });
    out.notifications.push({ trigger: 'TASK_DONE', facts: { goalId: c.goal.id, goalTitle: c.goal.title, goalCompleted: true } });
  }

  /** Value checks before the transaction: positive, finite, physically possible (anomaly flagged on impossible values). */
  private async validateValue(userId: string, goalId: string, body: AddProgressBody) {
    const goal = await this.goals.loadGoal(userId, goalId);
    if (goal.type !== 'QUANTITATIVE' && goal.type !== 'TIME_BASED') {
      throw badRequest('OPERATION_NOT_SUPPORTED', `Manual progress is not supported for ${goal.type} goals`);
    }
    if (!Number.isFinite(body.value) || body.value <= 0) {
      // TODO(spec §6): correcting a wrong value (negative progress) undecided – rejected for now
      throw badRequest('INVALID_VALUE', 'Progress value must be a positive number');
    }
    if (body.value > PROVISIONAL_MAX_VALUE_PER_OP) {
      await this.flag(userId, 'IMPOSSIBLE_PROGRESS_VALUE', { goalId, value: body.value, reason: 'value_per_op_cap' });
      throw badRequest('IMPOSSIBLE_VALUE', 'Progress value is unrealistically high');
    }
    const cap = goal.type === 'TIME_BASED' ? 1440 : dailyCapForUnit(goal.unit);
    if (cap !== null) {
      const tz = await this.goals.getTimezone(userId);
      const dayStart = startOfLocalDay(localDateKey(clock.now(), tz), tz);
      const today = await this.prisma.progressEntry.findMany({ where: { goalId, kind: 'VALUE_ADDED', revertedAt: null, occurredAt: { gte: dayStart } } });
      const sum = today.reduce((s, e) => s + (e.value ?? 0), 0) + body.value;
      if (sum > cap) {
        await this.flag(userId, 'IMPOSSIBLE_PROGRESS_VALUE', { goalId, value: body.value, dayTotal: sum, cap, unit: goal.unit ?? 'minutes' });
        throw badRequest('IMPOSSIBLE_VALUE', `More than ${cap} ${goal.unit ?? 'minutes'} in one day is not possible`);
      }
    }
  }

  private async flag(userId: string, type: string, details: Record<string, unknown>) {
    await this.gamification.flagAnomaly(userId, type, details).catch((e: unknown) => this.logger.warn(`flagAnomaly failed: ${String(e)}`));
  }

  /** Replay of an already processed clientOpId → original response with duplicate:true. */
  private async findReplay(userId: string, goalId: string, clientOpId: string, scope: string): Promise<ProgressResultDto | null> {
    const record = await this.prisma.idempotencyRecord.findUnique({ where: { userId_key: { userId, key: clientOpId } } });
    if (record) {
      if (record.scope !== scope) throw conflict('IDEMPOTENCY_KEY_REUSED', 'clientOpId was already used for a different operation');
      return { ...(record.response as unknown as ProgressResultDto), duplicate: true };
    }
    const entry = await this.prisma.progressEntry.findUnique({ where: { userId_clientOpId: { userId, clientOpId } } });
    if (!entry) return null;
    if (entry.goalId !== goalId) throw conflict('IDEMPOTENCY_KEY_REUSED', 'clientOpId was already used for a different goal');
    // processed but response not stored yet (concurrent request / crash between commit and store)
    return { goal: await this.goals.getOne(userId, goalId), rewards: { ...EMPTY_REWARDS, achievementsUnlocked: [] }, duplicate: true };
  }

  private async run(
    userId: string,
    goalId: string,
    op: ProgressOpBody,
    scope: string,
    exec: (c: OpContext) => Promise<OpOutcome>,
    precheck?: () => Promise<void>,
  ): Promise<ProgressResultDto> {
    const replay = await this.findReplay(userId, goalId, op.clientOpId, scope);
    if (replay) return replay;

    const goal = await this.goals.loadGoal(userId, goalId);
    if (precheck) await precheck();
    const tz = await this.goals.getTimezone(userId);
    const now = clock.now();
    const clientTs = new Date(op.clientTimestamp);
    const validClientTs = Number.isNaN(clientTs.getTime()) ? null : clientTs;

    let outcome: OpOutcome;
    try {
      outcome = await this.prisma.$transaction((tx) => exec({ tx, goal, userId, tz, now, op, clientTs: validClientTs }));
    } catch (e) {
      if (e instanceof Abort) throw e.inner;
      if (isUniqueViolation(e)) {
        const raced = await this.findReplay(userId, goalId, op.clientOpId, scope);
        if (raced) return raced;
      }
      throw e;
    }

    // ── after commit: anti-cheat signal, gamification, feed, notifications (never fail the request)
    if (validClientTs && Math.abs(validClientTs.getTime() - now.getTime()) > PROVISIONAL_CLIENT_CLOCK_SKEW_ANOMALY_MS) {
      await this.flag(userId, 'CLIENT_CLOCK_SKEW', { goalId, clientOpId: op.clientOpId, clientTimestamp: op.clientTimestamp, serverTime: now.toISOString() });
    }
    const rewards: RewardsDto[] = [];
    for (const ev of outcome.events) {
      try {
        rewards.push(await this.gamification.onEvent(ev));
      } catch (e) {
        this.logger.warn(`gamification ${ev.kind} failed: ${String(e)}`);
      }
    }
    const dto = await this.goals.getOne(userId, goalId);
    for (const a of outcome.activities) {
      await this.activity
        // social looks up the title itself and applies goal visibility – never pass titles here
        .publish(userId, a.type, { percent: Math.round(dto.progress * 100) }, goalId)
        .catch((e: unknown) => this.logger.warn(`activity ${a.type} failed: ${String(e)}`));
    }
    for (const n of outcome.notifications) {
      await this.notifications.onUserEvent(userId, n.trigger, n.facts).catch((e: unknown) => this.logger.warn(`notification failed: ${String(e)}`));
    }
    if (outcome.checkDayPlan) {
      try {
        const plan = await this.goals.getTodayPlan(userId, tz, now);
        if (plan.items.length && plan.percent === 100) {
          await this.notifications.onUserEvent(userId, 'DAY_PLAN_DONE', { dayKey: plan.todayKey, items: plan.items.length });
        }
      } catch (e) {
        this.logger.warn(`DAY_PLAN_DONE check failed: ${String(e)}`);
      }
    }

    const result: ProgressResultDto = { goal: dto, rewards: mergeRewards(rewards), duplicate: false };
    try {
      await this.prisma.idempotencyRecord.create({ data: { userId, key: op.clientOpId, scope, response: result as unknown as object } });
    } catch (e) {
      if (!isUniqueViolation(e)) this.logger.warn(`idempotency record failed: ${String(e)}`);
    }
    return result;
  }
}
