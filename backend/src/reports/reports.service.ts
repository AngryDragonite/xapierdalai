import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Inject, forwardRef } from '@nestjs/common';
import type { WeeklyReport, WeeklyTitle } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import { dateToDayKey } from '../notifications/local-time';
import { WEEKLY_TITLE_LABELS, type PublicUserDto, type WeeklyReportDto, type WeeklyTitleCode } from '../shared';
import { PROVISIONAL_REPORT_REACTIONS } from './reports.config';
import type { ReportContent } from './report-types';

/** Titles are shown for a week after the report is published (spec §18). */
const TITLE_VISIBLE_MS = 7 * 86_400_000;

export interface CurrentTitleDto {
  groupId: string;
  periodStart: string;
  user: PublicUserDto;
  code: WeeklyTitleCode;
  label: string;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  private async memberGroupIds(userId: string): Promise<string[]> {
    const m = await this.prisma.groupMember.findMany({ where: { userId, leftAt: null }, select: { groupId: true } });
    return m.map((x) => x.groupId);
  }

  private async loadForMember(userId: string, reportId: string): Promise<WeeklyReport & { group: { name: string } | null }> {
    const r = await this.prisma.weeklyReport.findUnique({ where: { id: reportId }, include: { group: { select: { name: true } } } });
    if (!r || r.status !== 'PUBLISHED') throw new NotFoundException({ code: 'REPORT_NOT_FOUND', message: 'Report not found' });
    if (r.groupId) {
      const member = await this.prisma.groupMember.findFirst({ where: { groupId: r.groupId, userId, leftAt: null } });
      if (!member) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Only group members can see this report' });
    } else if (r.userId !== userId) {
      throw new NotFoundException({ code: 'REPORT_NOT_FOUND', message: 'Report not found' });
    }
    return r;
  }

  async publicUsers(userIds: string[], groupId: string | null): Promise<Map<string, PublicUserDto>> {
    const ids = [...new Set(userIds)];
    if (!ids.length) return new Map();
    const [users, stats, titles] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, username: true, avatar: true } }),
      this.prisma.userStats.findMany({ where: { userId: { in: ids } }, select: { userId: true, level: true } }),
      groupId ? this.currentTitles([groupId]) : Promise.resolve([] as { userId: string; code: string }[]),
    ]);
    const lvl = new Map(stats.map((s) => [s.userId, s.level]));
    const out = new Map<string, PublicUserDto>();
    for (const u of users) {
      const level = lvl.get(u.id) ?? 1;
      const t = titles.find((x) => x.userId === u.id);
      out.set(u.id, {
        id: u.id,
        username: u.username,
        avatar: u.avatar,
        level,
        rank: this.gamification.rankForLevel(level),
        weeklyTitle: t ? WEEKLY_TITLE_LABELS[t.code as WeeklyTitleCode] ?? null : null,
      });
    }
    return out;
  }

  /** Titles of the latest report per group, if published within the last week. */
  private async currentTitles(groupIds: string[]): Promise<{ userId: string; groupId: string; periodStart: Date; code: string }[]> {
    if (!groupIds.length) return [];
    const since = new Date(Date.now() - TITLE_VISIBLE_MS);
    const reports = await this.prisma.weeklyReport.findMany({
      where: { groupId: { in: groupIds }, status: 'PUBLISHED', publishedAt: { gte: since } },
      orderBy: { periodStart: 'desc' },
      select: { groupId: true, periodStart: true },
    });
    const latest = new Map<string, Date>();
    for (const r of reports) if (r.groupId && !latest.has(r.groupId)) latest.set(r.groupId, r.periodStart);
    if (!latest.size) return [];
    return this.prisma.weeklyTitle.findMany({
      where: { OR: [...latest.entries()].map(([groupId, periodStart]) => ({ groupId, periodStart })) },
    });
  }

  async toDto(r: WeeklyReport & { group: { name: string } | null }, viewerId: string): Promise<WeeklyReportDto> {
    const content = (r.content as unknown as ReportContent | null) ?? { intro: '', sections: [], summary: '' };
    const [titles, reactions] = await Promise.all([
      r.groupId ? this.prisma.weeklyTitle.findMany({ where: { groupId: r.groupId, periodStart: r.periodStart } }) : Promise.resolve([] as WeeklyTitle[]),
      this.prisma.reportReaction.findMany({ where: { reportId: r.id } }),
    ]);
    const users = await this.publicUsers(titles.map((t) => t.userId), r.groupId);
    const byEmoji = new Map<string, { count: number; mine: boolean }>();
    for (const x of reactions) {
      const e = byEmoji.get(x.emoji) ?? { count: 0, mine: false };
      e.count++;
      if (x.userId === viewerId) e.mine = true;
      byEmoji.set(x.emoji, e);
    }
    return {
      id: r.id,
      groupId: r.groupId,
      groupName: r.group?.name ?? null,
      periodStart: dateToDayKey(r.periodStart),
      periodEnd: dateToDayKey(r.periodEnd),
      status: r.status as WeeklyReportDto['status'],
      intro: content.intro,
      sections: content.sections.map((s) => ({ userId: s.userId, heading: s.heading, body: s.body })),
      summary: content.summary,
      titles: titles
        .filter((t) => users.has(t.userId))
        .map((t) => ({ user: users.get(t.userId)!, code: t.code as WeeklyTitleCode, label: WEEKLY_TITLE_LABELS[t.code as WeeklyTitleCode] ?? t.code })),
      reactions: [...byEmoji.entries()].map(([emoji, v]) => ({ emoji, ...v })),
      publishedAt: r.publishedAt?.toISOString() ?? null,
    };
  }

  async list(userId: string, groupId?: string): Promise<WeeklyReportDto[]> {
    const mine = await this.memberGroupIds(userId);
    if (groupId && !mine.includes(groupId)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not a member of this group' });
    const rows = await this.prisma.weeklyReport.findMany({
      where: { status: 'PUBLISHED', groupId: { in: groupId ? [groupId] : mine } },
      include: { group: { select: { name: true } } },
      orderBy: { periodStart: 'desc' },
      take: 50,
    });
    return Promise.all(rows.map((r) => this.toDto(r, userId)));
  }

  async get(userId: string, reportId: string): Promise<WeeklyReportDto> {
    return this.toDto(await this.loadForMember(userId, reportId), userId);
  }

  /** Toggle a reaction. */
  async react(userId: string, reportId: string, emoji: string): Promise<void> {
    if (!PROVISIONAL_REPORT_REACTIONS.includes(emoji)) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: `emoji must be one of ${PROVISIONAL_REPORT_REACTIONS.join(' ')}` });
    }
    await this.loadForMember(userId, reportId);
    const del = await this.prisma.reportReaction.deleteMany({ where: { reportId, userId, emoji } });
    if (del.count === 0) {
      await this.prisma.reportReaction.create({ data: { reportId, userId, emoji } }).catch((e: { code?: string }) => {
        if (e.code !== 'P2002') throw e;
      });
    }
  }

  /** Only the caller's own section + their titles – for image export without other members' data (spec §17). */
  async myFragment(userId: string, reportId: string): Promise<{ heading: string; body: string; title?: string }> {
    const r = await this.loadForMember(userId, reportId);
    const content = r.content as unknown as ReportContent | null;
    const section = content?.sections.find((s) => s.userId === userId);
    if (!section) throw new NotFoundException({ code: 'FRAGMENT_NOT_FOUND', message: 'You have no section in this report' });
    const titles = r.groupId ? await this.prisma.weeklyTitle.findMany({ where: { groupId: r.groupId, periodStart: r.periodStart, userId } }) : [];
    const title = titles.map((t) => WEEKLY_TITLE_LABELS[t.code as WeeklyTitleCode] ?? t.code).join(', ');
    return { heading: section.heading, body: section.body, ...(title ? { title } : {}) };
  }

  async titles(userId: string, groupId?: string): Promise<CurrentTitleDto[]> {
    const mine = await this.memberGroupIds(userId);
    if (groupId && !mine.includes(groupId)) throw new ForbiddenException({ code: 'FORBIDDEN', message: 'Not a member of this group' });
    const groups = groupId ? [groupId] : mine;
    const out: CurrentTitleDto[] = [];
    for (const gid of groups) {
      const rows = await this.currentTitles([gid]);
      if (!rows.length) continue;
      const users = await this.publicUsers(rows.map((r) => r.userId), gid);
      for (const t of rows) {
        const u = users.get(t.userId);
        if (!u) continue;
        out.push({ groupId: gid, periodStart: dateToDayKey(t.periodStart), user: u, code: t.code as WeeklyTitleCode, label: WEEKLY_TITLE_LABELS[t.code as WeeklyTitleCode] ?? t.code });
      }
    }
    return out;
  }
}
