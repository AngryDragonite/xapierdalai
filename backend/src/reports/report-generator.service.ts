import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PROVISIONAL_MAX_TOKENS } from '../ai/ai.config';
import { LlmRegistry } from '../ai/providers/llm-registry';
import { PrismaService } from '../common/prisma.service';
import { addDays, dateToDayKey, dayKeyToDate, localParts, weekdayOf } from '../notifications/local-time';
import { NotificationsService } from '../notifications/notifications.service';
import type { Personality, RoastLevel, WeeklyTitleCode } from '../shared';
import { ActivityService } from '../social/activity.service';
import { privateStringsOf, toShareableMember } from './privacy';
import { buildReportSystemPrompt, buildReportUserPrompt, ReportPromptInput } from './report-prompt';
import { ReportStatsService, weekRange } from './report-stats.service';
import type { MemberWeekStats, ReportContent } from './report-types';
import { parseReportJson, validateReport } from './report-validator';
import {
  PROVISIONAL_PREVIOUS_REPORTS_IN_PROMPT,
  PROVISIONAL_REPORT_CATCHUP_HOURS,
  PROVISIONAL_REPORT_LOCK_MINUTES,
  PROVISIONAL_REPORT_MAX_ATTEMPTS,
  PROVISIONAL_REPORT_MINUTE,
  PROVISIONAL_REPORT_WEEKDAY,
  REPORT_CRON,
  REPORT_PUSH_BODY,
  REPORT_PUSH_TITLE,
} from './reports.config';
import { computeWeeklyTitles } from './titles';

/**
 * Week (Monday start) whose report is due at `now` in tz, or null.
 * Due from Sunday 20:00 local for PROVISIONAL_REPORT_CATCHUP_HOURS. TODO(spec §17).
 */
export function dueReportWeekStart(now: Date, tz: string): string | null {
  const lp = localParts(now, tz);
  const daysSinceReportDay = (lp.weekday - PROVISIONAL_REPORT_WEEKDAY + 7) % 7;
  const minutesSince = daysSinceReportDay * 1440 + lp.minuteOfDay - PROVISIONAL_REPORT_MINUTE;
  if (minutesSince < 0 || minutesSince >= PROVISIONAL_REPORT_CATCHUP_HOURS * 60) return null;
  const reportDay = addDays(lp.dayKey, -daysSinceReportDay);
  // the reported week ends on the Sunday on/before the report day
  const sunday = addDays(reportDay, -weekdayOf(reportDay));
  return addDays(sunday, -6);
}

export type RunResult = 'PUBLISHED' | 'SKIPPED' | 'FAILED' | 'NO_MEMBERS';

@Injectable()
export class ReportGeneratorService {
  private readonly log = new Logger('ReportGenerator');
  private ticking = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmRegistry,
    private readonly stats: ReportStatsService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => ActivityService)) private readonly activity: ActivityService,
  ) {}

  @Cron(REPORT_CRON)
  async tick(now: Date = new Date()): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const groups = await this.prisma.group.findMany({ select: { id: true, timezone: true } });
      for (const g of groups) {
        const start = dueReportWeekStart(now, g.timezone);
        if (start) await this.ensureReport(g.id, start).catch((e) => this.log.error(`ensureReport ${g.id}: ${(e as Error).message}`));
      }
      const claimable = await this.prisma.weeklyReport.findMany({
        where: {
          groupId: { not: null },
          attempts: { lt: PROVISIONAL_REPORT_MAX_ATTEMPTS },
          OR: [{ status: { in: ['PENDING', 'FAILED'] } }, { status: 'GENERATING', lockedUntil: { lt: now } }],
        },
        select: { id: true },
        take: 100,
      });
      for (const r of claimable) await this.runReport(r.id, now);
    } catch (e) {
      this.log.error(`report tick failed: ${(e as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  /** Creates the PENDING row once per (group, week) – the unique key makes this idempotent. */
  async ensureReport(groupId: string, weekStart: string): Promise<void> {
    try {
      await this.prisma.weeklyReport.create({
        data: { groupId, periodStart: dayKeyToDate(weekStart), periodEnd: dayKeyToDate(addDays(weekStart, 6)), status: 'PENDING' },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return;
      if ((e as { code?: string }).code === 'P2002') return;
      throw e;
    }
  }

  /**
   * Claim (PENDING/FAILED or expired GENERATING → GENERATING via conditional updateMany), generate,
   * publish (GENERATING → PUBLISHED, conditional again). Only the run that wins the publish transition
   * sends pushes and the activity event, so retries / concurrent instances never publish twice.
   */
  async runReport(reportId: string, now: Date = new Date()): Promise<RunResult> {
    const claim = await this.prisma.weeklyReport.updateMany({
      where: {
        id: reportId,
        attempts: { lt: PROVISIONAL_REPORT_MAX_ATTEMPTS },
        OR: [
          { status: { in: ['PENDING', 'FAILED'] }, OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }] },
          { status: 'GENERATING', lockedUntil: { lt: now } },
        ],
      },
      data: { status: 'GENERATING', lockedUntil: new Date(now.getTime() + PROVISIONAL_REPORT_LOCK_MINUTES * 60_000), attempts: { increment: 1 } },
    });
    if (claim.count !== 1) return 'SKIPPED';

    try {
      const report = await this.prisma.weeklyReport.findUnique({ where: { id: reportId }, include: { group: true } });
      if (!report?.group || !report.groupId) throw new Error('report/group not found');
      const group = report.group;
      const weekStart = dateToDayKey(report.periodStart);
      const week = weekRange(weekStart, group.timezone);
      const prev = weekRange(addDays(weekStart, -7), group.timezone);

      const members = await this.prisma.groupMember.findMany({ where: { groupId: group.id, leftAt: null, joinedAt: { lt: week.endUtc } } });
      const all = (await Promise.all(members.map((m) => this.stats.memberStats(m.userId, week, prev)))).filter((x): x is MemberWeekStats => !!x);
      const optedIn = all.filter((m) => m.optIn);
      if (!optedIn.length) {
        await this.prisma.weeklyReport.deleteMany({ where: { id: reportId, status: 'GENERATING' } });
        return 'NO_MEMBERS';
      }

      const titles = computeWeeklyTitles(
        optedIn.map((m) => ({
          userId: m.userId,
          screenStatus: m.screen.status,
          totalMinutes: m.screen.totalMinutes,
          distractionMinutes: m.screen.distractionMinutes,
          socialMinutes: m.screen.socialMinutes,
          metaMinutes: m.screen.metaMinutes,
          nightMinutes: m.screen.nightMinutes,
          completionPercent: m.completionPercent,
          prevCompletionPercent: m.prevCompletionPercent,
          activityCount: m.activityCount,
          postponedCount: m.postponedCount,
        })),
      );
      const titlesOf = (uid: string) => titles.filter((t) => t.userId === uid).map((t) => t.code as WeeklyTitleCode);

      const prevReports = await this.prisma.weeklyReport.findMany({
        where: { groupId: group.id, status: 'PUBLISHED', periodStart: { lt: report.periodStart } },
        orderBy: { periodStart: 'desc' },
        take: PROVISIONAL_PREVIOUS_REPORTS_IN_PROMPT,
        select: { content: true },
      });
      const owner = await this.prisma.userSettings.findUnique({ where: { userId: group.ownerId } });
      const shareable = optedIn.map((m) => toShareableMember(m, titlesOf(m.userId)));
      const input: ReportPromptInput = {
        groupName: group.name,
        periodStart: week.startDay,
        periodEnd: week.endDay,
        // TODO(spec §17): narrator personality undecided – provisional: group owner's personality.
        personality: (owner?.personality as Personality) ?? 'TRAINER',
        groupLevel: Math.min(...shareable.map((m) => m.maxRoastLevel)) as RoastLevel,
        members: shareable,
        previousReports: prevReports.map((r) => (r.content as { summary?: string } | null)?.summary ?? '').filter(Boolean),
      };
      const privateStrings = optedIn.flatMap(privateStringsOf);
      const gen = await this.generate(input, privateStrings);

      const published = await this.prisma.$transaction(async (tx) => {
        const res = await tx.weeklyReport.updateMany({
          where: { id: reportId, status: 'GENERATING' },
          data: {
            status: 'PUBLISHED',
            content: gen.content as unknown as Prisma.InputJsonValue,
            inputStats: { members: shareable } as unknown as Prisma.InputJsonValue,
            model: gen.model,
            publishedAt: new Date(),
            lockedUntil: null,
          },
        });
        if (res.count !== 1) return false;
        if (titles.length) {
          await tx.weeklyTitle.createMany({
            data: titles.map((t) => ({ userId: t.userId, groupId: group.id, periodStart: report.periodStart, code: t.code })),
            skipDuplicates: true,
          });
        }
        return true;
      });
      if (!published) return 'SKIPPED';

      // side effects – exactly once, by the run that won the publish transition
      for (const m of members) {
        if (m.muted) continue;
        await this.notifications.sendPush(m.userId, REPORT_PUSH_TITLE, REPORT_PUSH_BODY, { type: 'WEEKLY_REPORT', reportId });
      }
      await this.activity.publish(group.ownerId, 'WEEKLY_REPORT', { reportId });
      return 'PUBLISHED';
    } catch (e) {
      this.log.warn(`report ${reportId} failed: ${(e as Error).message}`);
      await this.prisma.weeklyReport
        .updateMany({ where: { id: reportId, status: 'GENERATING' }, data: { status: 'FAILED', lockedUntil: null } })
        .catch(() => undefined);
      return 'FAILED';
    }
  }

  /** REPORT model, JSON mode, validate, one regeneration with feedback; throws when still invalid. */
  async generate(input: ReportPromptInput, privateStrings: string[]): Promise<{ content: ReportContent; model: string }> {
    const system = buildReportSystemPrompt(input);
    const facts = { group: input.groupName, periodStart: input.periodStart, periodEnd: input.periodEnd, members: input.members };
    let feedback: string | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await this.llm.complete('REPORT', {
        system,
        user: buildReportUserPrompt(input, feedback),
        maxTokens: PROVISIONAL_MAX_TOKENS.REPORT,
        jsonMode: true,
      });
      const content = parseReportJson(res.text);
      if (!content) {
        feedback = 'output was not the required JSON object';
        continue;
      }
      const reasons = validateReport(content, { members: input.members, groupLevel: input.groupLevel, facts, privateStrings });
      if (!reasons.length) return { content, model: res.model };
      feedback = reasons.slice(0, 10).join('; ');
      this.log.warn(`report rejected: ${feedback}`);
    }
    throw new Error(`report invalid after regeneration: ${feedback}`);
  }
}
