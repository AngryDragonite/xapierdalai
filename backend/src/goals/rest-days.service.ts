import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { badRequest } from '../common/errors';
import { dateToKey, diffDays, keyToDate, localDateKey } from '../common/time';
import { GoalsService } from './goals.service';
import { PROVISIONAL_REST_DAY_MAX_AHEAD_DAYS } from './goals.constants';

/**
 * Rest days (spec §5.2, §9, §13): goalId null = whole day off. Only today and future days can be changed –
 * declaring a rest day retroactively would rescue streaks (anti-cheat). TODO(spec §13): rules undecided.
 */
@Injectable()
export class RestDaysService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly goals: GoalsService,
  ) {}

  async list(userId: string, from: string, to: string): Promise<{ date: string; goalId: string | null }[]> {
    if (from > to) throw badRequest('VALIDATION_FAILED', 'from must be <= to');
    if (diffDays(from, to) > 366) throw badRequest('VALIDATION_FAILED', 'range too long (max 366 days)');
    const rows = await this.prisma.restDay.findMany({
      where: { userId, date: { gte: keyToDate(from), lte: keyToDate(to) } },
      orderBy: { date: 'asc' },
    });
    return rows.map((r) => ({ date: dateToKey(r.date), goalId: r.goalId }));
  }

  private async assertChangeable(userId: string, date: string, goalId?: string) {
    const tz = await this.goals.getTimezone(userId);
    const today = localDateKey(clock.now(), tz);
    if (date < today) throw badRequest('REST_DAY_IN_PAST', 'Rest days cannot be changed retroactively');
    if (diffDays(today, date) > PROVISIONAL_REST_DAY_MAX_AHEAD_DAYS) throw badRequest('REST_DAY_TOO_FAR', `Rest days can be planned at most ${PROVISIONAL_REST_DAY_MAX_AHEAD_DAYS} days ahead`);
    if (goalId) await this.goals.loadGoal(userId, goalId);
  }

  async set(userId: string, date: string, goalId?: string): Promise<void> {
    await this.assertChangeable(userId, date, goalId);
    // NULL goalId is not covered by the unique index in Postgres → find first
    const existing = await this.prisma.restDay.findFirst({ where: { userId, date: keyToDate(date), goalId: goalId ?? null } });
    if (!existing) await this.prisma.restDay.create({ data: { userId, date: keyToDate(date), goalId: goalId ?? null } });
  }

  async remove(userId: string, date: string, goalId?: string): Promise<void> {
    await this.assertChangeable(userId, date, goalId);
    await this.prisma.restDay.deleteMany({ where: { userId, date: keyToDate(date), goalId: goalId ?? null } });
  }
}
