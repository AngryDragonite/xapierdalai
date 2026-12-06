import { Injectable, Inject, forwardRef } from '@nestjs/common';
import type { AchievementDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { ActivityService } from '../social/activity.service';
import { ACHIEVEMENTS, ACHIEVEMENT_LIST, type AchievementCode } from './achievements.catalogue';
import { isUniqueViolation } from './anti-cheat.service';

@Injectable()
export class AchievementsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => ActivityService)) private readonly activity: ActivityService,
  ) {}

  /** Idempotent unlock (PK userId+code). Returns true only the first time. Publishes ACHIEVEMENT activity. */
  async unlock(userId: string, code: AchievementCode): Promise<boolean> {
    try {
      await this.prisma.userAchievement.create({ data: { userId, code } });
    } catch (err) {
      if (isUniqueViolation(err)) return false;
      throw err;
    }
    await this.activity.publish(userId, 'ACHIEVEMENT', { achievement: ACHIEVEMENTS[code].title });
    return true;
  }

  /** Unlock several; returns the codes unlocked now. */
  async unlockAll(userId: string, codes: AchievementCode[]): Promise<string[]> {
    const out: string[] = [];
    for (const c of codes) if (await this.unlock(userId, c)) out.push(c);
    return out;
  }

  async list(userId: string): Promise<AchievementDto[]> {
    const rows = await this.prisma.userAchievement.findMany({ where: { userId } });
    const at = new Map(rows.map((r) => [r.code, r.unlockedAt]));
    return ACHIEVEMENT_LIST.map((a) => ({
      code: a.code,
      title: a.title,
      description: a.description,
      unlockedAt: at.get(a.code)?.toISOString() ?? null,
    }));
  }

  /** "Przetrwałem raport kompromitacji": a PUBLISHED weekly report in a group the user belonged to when it was published. */
  async checkGroupReportSurvived(userId: string): Promise<string[]> {
    const memberships = await this.prisma.groupMember.findMany({ where: { userId }, select: { groupId: true, joinedAt: true } });
    if (!memberships.length) return [];
    const report = await this.prisma.weeklyReport.findFirst({
      where: {
        status: 'PUBLISHED',
        OR: memberships.map((m) => ({ groupId: m.groupId, publishedAt: { gte: m.joinedAt } })),
      },
      select: { id: true },
    });
    return report ? this.unlockAll(userId, ['GROUP_REPORT_SURVIVED']) : [];
  }

  streakCodes(length: number): AchievementCode[] {
    const c: AchievementCode[] = [];
    if (length >= 7) c.push('STREAK_7');
    if (length >= 30) c.push('STREAK_30');
    return c;
  }

  levelCodes(level: number): AchievementCode[] {
    const c: AchievementCode[] = [];
    if (level >= 10) c.push('LEVEL_10');
    if (level >= 50) c.push('LEVEL_50');
    return c;
  }
}
