import { Injectable, Inject, forwardRef } from '@nestjs/common';
import type { DashboardDto, Personality } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { addDays, localDateKey, localMinuteOfDay } from '../common/time';
import { AiService } from '../ai/ai.service';
import { GoalsService } from '../goals/goals.service';
import { PROVISIONAL_UPCOMING_DEADLINE_DAYS } from '../goals/goals.constants';
import { ScreenTimeService } from '../screen-time/screen-time.service';
import { UsersService } from '../users/users.service';
import { deriveMood } from './mood';
import { PROVISIONAL_MAX_UPCOMING_DEADLINES, PROVISIONAL_NEW_REPORT_DAYS } from './dashboard.constants';

@Injectable()
export class DashboardService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly goals: GoalsService,
    private readonly screenTime: ScreenTimeService,
    @Inject(forwardRef(() => AiService)) private readonly ai: AiService,
  ) {}

  async get(userId: string): Promise<DashboardDto> {
    const now = clock.now();
    const settings = await this.users.getSettings(userId);
    const tz = settings.timezone;
    const todayKey = localDateKey(now, tz);

    const [profile, plan, st, deadlines, newWeeklyReportId, lastComment] = await Promise.all([
      this.users.getProfile(userId),
      this.goals.getTodayPlan(userId, tz, now),
      this.screenTime.todayOverview(userId, tz, now),
      this.upcomingDeadlines(userId, tz, todayKey),
      this.latestReportId(userId, now),
      this.ai.getComment(userId, 'DASHBOARD_COMMENT').catch(() => null),
    ]);

    return {
      personality: settings.personality as Personality,
      mood: deriveMood({
        localMinute: localMinuteOfDay(now, tz),
        planItems: plan.items.length,
        planPercent: plan.percent,
        limitExceeded: st.exceededLimits.length > 0,
        isRestDay: plan.isRestDay,
      }),
      lastComment,
      profile,
      todayPlanPercent: plan.percent,
      todayItems: plan.items,
      upcomingDeadlines: deadlines,
      screenTimeToday: st.screenTimeToday,
      exceededLimits: st.exceededLimits,
      newWeeklyReportId,
      isRestDay: plan.isRestDay,
    };
  }

  private async upcomingDeadlines(userId: string, tz: string, todayKey: string): Promise<DashboardDto['upcomingDeadlines']> {
    const goals = await this.prisma.goal.findMany({
      where: { userId, deletedAt: null, status: 'ACTIVE', deadline: { not: null } },
      orderBy: { deadline: 'asc' },
    });
    const limit = addDays(todayKey, PROVISIONAL_UPCOMING_DEADLINE_DAYS);
    return goals
      .filter((g) => {
        const k = localDateKey(g.deadline as Date, tz);
        return k >= todayKey && k <= limit;
      })
      .slice(0, PROVISIONAL_MAX_UPCOMING_DEADLINES)
      .map((g) => ({ goalId: g.id, title: g.title, deadline: (g.deadline as Date).toISOString() }));
  }

  /** Latest PUBLISHED weekly report of the user's groups (or their individual one) from the last N days. */
  private async latestReportId(userId: string, now: Date): Promise<string | null> {
    const memberships = await this.prisma.groupMember.findMany({ where: { userId, leftAt: null } });
    const since = new Date(now.getTime() - PROVISIONAL_NEW_REPORT_DAYS * 86_400_000);
    const report = await this.prisma.weeklyReport.findFirst({
      where: {
        status: 'PUBLISHED',
        publishedAt: { gte: since },
        OR: [{ groupId: { in: memberships.map((m) => m.groupId) } }, { userId }],
      },
      orderBy: { publishedAt: 'desc' },
    });
    return report?.id ?? null;
  }
}
