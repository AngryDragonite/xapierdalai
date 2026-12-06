import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../common/prisma.service';
import { AchievementsService } from './achievements.service';
import { PROVISIONAL_STREAK_AT_RISK_HOUR, STREAK_DAY_CLOSE_HOUR } from './gamification.config';
import { StreakService } from './streak.service';
import { addDays, dayKey, localHour, safeTz } from './time.util';

const BATCH = 500;

/**
 * Hourly job. For every timezone whose local hour just became:
 * - STREAK_DAY_CLOSE_HOUR (00:xx) → finalise "yesterday" for its users (lost streaks, catch-up, report achievement);
 * - PROVISIONAL_STREAK_AT_RISK_HOUR (evening) → STREAK_AT_RISK notifications.
 * Idempotent: running twice for the same hour changes nothing.
 * TODO(spec §13 DST): on days where local 00:xx does not exist the close is done by the next on-event catch-up.
 */
@Injectable()
export class GamificationScheduler {
  private readonly logger = new Logger(GamificationScheduler.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly streaks: StreakService,
    private readonly achievements: AchievementsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async hourly(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.runAt(new Date());
    } catch (err) {
      this.logger.error(`hourly gamification job failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async runAt(now: Date): Promise<void> {
    const tzs = await this.prisma.userSettings.findMany({ distinct: ['timezone'], select: { timezone: true } });
    for (const { timezone } of tzs) {
      const tz = safeTz(timezone);
      const hour = localHour(now, tz);
      const today = dayKey(now, tz);
      if (hour === STREAK_DAY_CLOSE_HOUR) {
        await this.forUsers(timezone, async (userId) => {
          await this.streaks.closeDay(userId, addDays(today, -1), tz);
          await this.achievements.checkGroupReportSurvived(userId);
        });
      }
      if (hour === PROVISIONAL_STREAK_AT_RISK_HOUR) {
        await this.forUsers(timezone, (userId) => this.streaks.checkAtRisk(userId, today, tz).then(() => undefined));
      }
    }
  }

  private async forUsers(timezone: string, fn: (userId: string) => Promise<void>): Promise<void> {
    let cursor: string | undefined;
    for (;;) {
      const rows = await this.prisma.userSettings.findMany({
        where: { timezone, user: { deletedAt: null } },
        select: { userId: true },
        orderBy: { userId: 'asc' },
        take: BATCH,
        ...(cursor ? { skip: 1, cursor: { userId: cursor } } : {}),
      });
      for (const r of rows) {
        try {
          await fn(r.userId);
        } catch (err) {
          this.logger.warn(`gamification job failed for user ${r.userId}: ${(err as Error).message}`);
        }
      }
      if (rows.length < BATCH) return;
      cursor = rows[rows.length - 1].userId;
    }
  }
}
