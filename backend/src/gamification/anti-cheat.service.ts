import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { PROVISIONAL_ANOMALY, TIME_UNITS } from './gamification.config';
import type { GamificationEvent } from './gamification.service';
import { dayKey, dayRangeUtc } from './time.util';

export type AnomalyType =
  | 'MASS_CREATE_DELETE'
  | 'REPEATED_TOGGLE'
  | 'REPEATED_IDENTICAL_OPS'
  | 'IMPOSSIBLE_VALUE'
  | 'CLIENT_CLOCK_SKEW';

export function isUniqueViolation(err: unknown): boolean {
  return !!err && typeof err === 'object' && (err as { code?: string }).code === 'P2002';
}

/**
 * Real anti-cheat (spec §19.4): DETECTION ONLY. Writes AnomalyFlag rows; never removes XP, never blocks,
 * never excludes anyone from rankings. An anomaly is not proof of cheating.
 * TODO(spec §19): anomaly rules/thresholds are provisional (see PROVISIONAL_ANOMALY).
 */
@Injectable()
export class AntiCheatService {
  private readonly logger = new Logger(AntiCheatService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Unconditional write (public contract GamificationService.flagAnomaly delegates here). */
  async flag(userId: string, type: string, details: Record<string, unknown>): Promise<void> {
    await this.prisma.anomalyFlag.create({ data: { userId, type, details: details as object } });
  }

  /** Write unless the same type+subject was already flagged within the dedupe window. Returns true if written. */
  async flagOnce(userId: string, type: AnomalyType, subject: string, details: Record<string, unknown>, now = new Date()): Promise<boolean> {
    const since = new Date(now.getTime() - PROVISIONAL_ANOMALY.dedupeWindowHours * 3_600_000);
    const existing = await this.prisma.anomalyFlag.findFirst({
      where: { userId, type, createdAt: { gte: since }, details: { path: ['subject'], equals: subject } },
      select: { id: true },
    });
    if (existing) return false;
    await this.flag(userId, type, { ...details, subject });
    return true;
  }

  /** Inspect an event; best-effort – never throws. Returns the anomaly types flagged (for tests/logs). */
  async inspect(event: GamificationEvent, tz: string, now = new Date()): Promise<AnomalyType[]> {
    const flagged: AnomalyType[] = [];
    try {
      const f = async (type: AnomalyType, subject: string, details: Record<string, unknown>) => {
        if (await this.flagOnce(event.userId, type, subject, details, now)) flagged.push(type);
      };
      switch (event.kind) {
        case 'GOAL_CREATED':
        case 'GOAL_DELETED': {
          const r = await this.detectMassCreateDelete(event.userId, now);
          if (r) await f('MASS_CREATE_DELETE', 'goals', r);
          break;
        }
        case 'CHECKPOINT_DONE':
        case 'CHECKPOINT_UNDONE': {
          const { windowHours, minOps } = PROVISIONAL_ANOMALY.repeatedToggle;
          const ops = await this.prisma.progressEntry.count({
            where: { userId: event.userId, checkpointId: event.checkpointId, occurredAt: { gte: new Date(now.getTime() - windowHours * 3_600_000) } },
          });
          if (ops >= minOps) await f('REPEATED_TOGGLE', `checkpoint:${event.checkpointId}`, { goalId: event.goalId, checkpointId: event.checkpointId, ops, windowHours });
          break;
        }
        case 'VALUE_ADDED': {
          const v = event.value;
          if (!Number.isFinite(v) || v < 0 || v > PROVISIONAL_ANOMALY.maxSingleValue) {
            await f('IMPOSSIBLE_VALUE', `entry:${event.progressEntryId}`, { goalId: event.goalId, value: String(v), reason: 'OUT_OF_RANGE' });
            break;
          }
          const { windowMinutes, minOps } = PROVISIONAL_ANOMALY.repeatedIdentical;
          const same = await this.prisma.progressEntry.count({
            where: { userId: event.userId, goalId: event.goalId, kind: 'VALUE_ADDED', value: v, occurredAt: { gte: new Date(now.getTime() - windowMinutes * 60_000) } },
          });
          if (same >= minOps) await f('REPEATED_IDENTICAL_OPS', `goal:${event.goalId}:value:${v}`, { goalId: event.goalId, value: v, ops: same, windowMinutes });
          const minutes = await this.minutesLoggedToday(event.userId, event.goalId, tz, now);
          if (minutes !== null && minutes > PROVISIONAL_ANOMALY.maxMinutesPerDay) {
            await f('IMPOSSIBLE_VALUE', `goal:${event.goalId}:day:${dayKey(now, tz)}`, { goalId: event.goalId, minutes, reason: 'MORE_THAN_24H_PER_DAY' });
          }
          break;
        }
        default:
          break;
      }
      if ('progressEntryId' in event) {
        const skew = await this.clockSkewMinutes(event.progressEntryId);
        if (skew !== null && Math.abs(skew) > PROVISIONAL_ANOMALY.maxClockSkewMinutes) {
          await f('CLIENT_CLOCK_SKEW', 'clock', { progressEntryId: event.progressEntryId, skewMinutes: Math.round(skew) });
        }
      }
    } catch (err) {
      this.logger.warn(`anomaly inspection failed: ${(err as Error).message}`);
    }
    return flagged;
  }

  async detectMassCreateDelete(userId: string, now = new Date()): Promise<Record<string, unknown> | null> {
    const { windowHours, minCreated, minDeleted } = PROVISIONAL_ANOMALY.massCreateDelete;
    const since = new Date(now.getTime() - windowHours * 3_600_000);
    const [created, deleted] = await Promise.all([
      this.prisma.goal.count({ where: { userId, createdAt: { gte: since } } }),
      this.prisma.goal.count({ where: { userId, deletedAt: { gte: since } } }),
    ]);
    return created >= minCreated && deleted >= minDeleted ? { created, deleted, windowHours } : null;
  }

  /** Sum of minutes logged today for a time-based goal; null if the goal isn't measured in minutes. */
  private async minutesLoggedToday(userId: string, goalId: string, tz: string, now: Date): Promise<number | null> {
    const goal = await this.prisma.goal.findUnique({ where: { id: goalId }, select: { type: true, unit: true } });
    if (!goal) return null;
    const isTime = goal.type === 'TIME_BASED' || (goal.unit != null && TIME_UNITS.includes(goal.unit.toLowerCase()));
    if (!isTime) return null;
    const { start, end } = dayRangeUtc(dayKey(now, tz), tz);
    const agg = await this.prisma.progressEntry.aggregate({
      where: { userId, goalId, kind: 'VALUE_ADDED', revertedAt: null, occurredAt: { gte: start, lt: end } },
      _sum: { value: true },
    });
    return agg._sum.value ?? 0;
  }

  private async clockSkewMinutes(progressEntryId: string): Promise<number | null> {
    const e = await this.prisma.progressEntry.findUnique({ where: { id: progressEntryId }, select: { clientTimestamp: true, occurredAt: true } });
    if (!e?.clientTimestamp) return null;
    return (e.clientTimestamp.getTime() - e.occurredAt.getTime()) / 60_000;
  }
}
