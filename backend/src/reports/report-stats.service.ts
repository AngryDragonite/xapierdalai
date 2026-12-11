import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { clampLevel } from '../ai/context/context-builder';
import { addDays, dayKeyToDate, localToUtc } from '../notifications/local-time';
import type { Gender, GoalType, Personality, ScreenTimeVisibility, Visibility } from '../shared';
import { effectiveRoastLevel, isMinorUser } from '../users/age';
import { META_PACKAGES, PROVISIONAL_MIN_COMPLETE_DAYS, SOCIAL_MEDIA_PACKAGES } from './reports.config';
import type { DataStatus, MemberWeekStats } from './report-types';

export interface WeekRange {
  startDay: string; // Monday YYYY-MM-DD
  endDay: string; // Sunday
  startUtc: Date;
  endUtc: Date; // exclusive
}

export function weekRange(startDay: string, tz: string): WeekRange {
  const endDay = addDays(startDay, 6);
  return { startDay, endDay, startUtc: localToUtc(startDay, 0, tz), endUtc: localToUtc(addDays(startDay, 7), 0, tz) };
}

const round = (n: number) => Math.round(n);

type GoalRow = {
  id: string;
  type: string;
  completedAt: Date | null;
  checkpoints: { completedAt: Date | null }[];
  cycles: { periodStart: Date; achieved: number; target: number }[];
};

/**
 * Goal completion (0..100) for a week; null when not derivable. TODO(spec §6/§16): weighting/scoring.
 * SCREEN_TIME_LIMIT: share of days (cycles) that stayed within the limit – using more is NOT progress.
 */
export function goalWeekPercent(g: GoalRow, r: WeekRange): number | null {
  const cycles = g.cycles.filter((c) => {
    const d = c.periodStart.toISOString().slice(0, 10);
    return d >= r.startDay && d <= r.endDay;
  });
  if (cycles.length && g.type === 'SCREEN_TIME_LIMIT') return round((cycles.filter((c) => c.achieved <= c.target).length / cycles.length) * 100);
  if (cycles.length) return round((cycles.reduce((a, c) => a + (c.target > 0 ? Math.min(1, c.achieved / c.target) : 0), 0) / cycles.length) * 100);
  if (g.checkpoints.length) return round((g.checkpoints.filter((c) => c.completedAt && c.completedAt < r.endUtc).length / g.checkpoints.length) * 100);
  if (g.type === 'ONE_TIME') return g.completedAt && g.completedAt < r.endUtc ? 100 : 0;
  return null;
}

function screenStatus(completeDays: number, anyDays: number): DataStatus {
  if (completeDays >= PROVISIONAL_MIN_COMPLETE_DAYS) return 'COMPLETE';
  return anyDays > 0 ? 'PARTIAL' : 'MISSING';
}

/** Aggregates raw weekly stats per member (reads other domains' tables – read-only). */
@Injectable()
export class ReportStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async memberStats(userId: string, week: WeekRange, prev: WeekRange): Promise<MemberWeekStats | null> {
    const p = this.prisma;
    const [user, settings, stats, globalStreak, xp, goals, activityCount, apps, syncs, prevSyncs, daily, prevDaily, dontBelieve, versions] = await Promise.all([
      p.user.findUnique({ where: { id: userId }, select: { username: true, deletedAt: true, declaredAge: true, declaredAgeAt: true, gender: true } }),
      p.userSettings.findUnique({ where: { userId } }),
      p.userStats.findUnique({ where: { userId } }),
      p.streak.findFirst({ where: { userId, goalId: null } }),
      p.xpLedgerEntry.aggregate({ where: { userId, createdAt: { gte: week.startUtc, lt: week.endUtc } }, _sum: { amount: true } }),
      p.goal.findMany({
        where: {
          userId,
          createdAt: { lt: week.endUtc },
          OR: [{ deletedAt: null }, { deletedAt: { gte: prev.startUtc } }],
          status: { not: 'ARCHIVED' },
        },
        include: {
          checkpoints: { where: { deletedAt: null }, select: { completedAt: true } },
          cycles: { where: { periodStart: { gte: dayKeyToDate(prev.startDay), lte: dayKeyToDate(week.endDay) } } },
        },
      }),
      p.progressEntry.count({ where: { userId, occurredAt: { gte: week.startUtc, lt: week.endUtc }, revertedAt: null } }),
      p.monitoredApp.findMany({ where: { userId } }),
      p.screenTimeSync.findMany({ where: { userId, date: { gte: dayKeyToDate(week.startDay), lte: dayKeyToDate(week.endDay) } } }),
      p.screenTimeSync.findMany({ where: { userId, date: { gte: dayKeyToDate(prev.startDay), lte: dayKeyToDate(prev.endDay) } } }),
      p.screenTimeDaily.findMany({ where: { userId, date: { gte: dayKeyToDate(week.startDay), lte: dayKeyToDate(week.endDay) } } }),
      p.screenTimeDaily.findMany({ where: { userId, date: { gte: dayKeyToDate(prev.startDay), lte: dayKeyToDate(prev.endDay) } } }),
      p.reaction.count({ where: { type: 'DONT_BELIEVE', createdAt: { gte: week.startUtc, lt: week.endUtc }, event: { actorId: userId } } }),
      p.goalVersion.findMany({ where: { goal: { userId } }, orderBy: [{ goalId: 'asc' }, { version: 'asc' }], select: { goalId: true, snapshot: true, validFrom: true } }),
    ]);
    if (!user || user.deletedAt || !settings) return null;

    const goalStats = goals
      .filter((g) => g.status !== 'SUSPENDED' || g.deletedAt === null)
      .map((g) => ({ g, week: goalWeekPercent(g, week), prev: goalWeekPercent(g, prev) }));
    const avg = (xs: (number | null)[]) => {
      const v = xs.filter((x): x is number => x !== null);
      return v.length ? round(v.reduce((a, b) => a + b, 0) / v.length) : null;
    };

    // postponed = deadline moved later in a version created this week. TODO(spec §18): definition.
    let postponedCount = 0;
    for (let i = 1; i < versions.length; i++) {
      const a = versions[i - 1];
      const b = versions[i];
      if (a.goalId !== b.goalId || b.validFrom < week.startUtc || b.validFrom >= week.endUtc) continue;
      const da = (a.snapshot as { deadline?: string | null })?.deadline;
      const db = (b.snapshot as { deadline?: string | null })?.deadline;
      if (da && db && new Date(db) > new Date(da)) postponedCount++;
    }

    const appByPkg = new Map(apps.map((a) => [a.packageName, a]));
    const sumScreen = (rows: typeof daily) => {
      let distraction = 0, total = 0, social = 0, meta = 0, night = 0;
      const perApp = new Map<string, number>();
      for (const r of rows) {
        const app = appByPkg.get(r.packageName);
        if (!app) continue; // only monitored apps
        total += r.foregroundMs;
        night += r.nightMs;
        if (app.countsAsDistraction) distraction += r.foregroundMs;
        if (SOCIAL_MEDIA_PACKAGES.has(r.packageName)) social += r.foregroundMs;
        if (META_PACKAGES.has(r.packageName)) meta += r.foregroundMs;
        if (app.countsAsDistraction) perApp.set(app.label, (perApp.get(app.label) ?? 0) + r.foregroundMs); // only distractions are "the enemy"
      }
      const min = (ms: number) => round(ms / 60_000);
      return {
        distraction: min(distraction), total: min(total), social: min(social), meta: min(meta), night: min(night),
        apps: [...perApp.entries()].map(([label, ms]) => ({ label, minutes: min(ms) })).sort((a, b) => b.minutes - a.minutes),
      };
    };
    const dayCounts = (rows: typeof syncs) => {
      const complete = new Set<string>(), any = new Set<string>();
      for (const s of rows) {
        const d = s.date.toISOString().slice(0, 10);
        if (s.permissionGranted) any.add(d);
        if (s.permissionGranted && s.complete) complete.add(d);
      }
      return { complete: complete.size, any: any.size };
    };
    const wc = dayCounts(syncs);
    const pc = dayCounts(prevSyncs);
    const cur = sumScreen(daily);
    const prv = sumScreen(prevDaily);
    const prevStatus = screenStatus(pc.complete, pc.any);

    return {
      userId,
      username: user.username,
      personality: settings.personality as Personality,
      // minors: never above MINOR_MAX_ROAST_LEVEL (also caps the group-wide level)
      roastLevel: effectiveRoastLevel(clampLevel(settings.roastLevel), isMinorUser(user, week.endUtc)),
      gender: (user.gender as Gender | null) ?? null,
      optIn: settings.groupRoastOptIn,
      screenTimeVisibility: settings.screenTimeVisibility as ScreenTimeVisibility,
      level: stats?.level ?? 1,
      globalStreak: globalStreak?.current ?? 0,
      xpThisWeek: xp._sum.amount ?? 0,
      goals: goalStats.map((x) => ({ title: x.g.title, type: x.g.type as GoalType, visibility: x.g.visibility as Visibility, weekPercent: x.week })),
      completionPercent: avg(goalStats.map((x) => x.week)),
      prevCompletionPercent: avg(goalStats.filter((x) => x.g.createdAt < prev.endUtc).map((x) => x.prev)),
      activityCount,
      postponedCount,
      screen: {
        status: screenStatus(wc.complete, wc.any),
        prevStatus,
        completeDays: wc.complete,
        distractionMinutes: cur.distraction,
        totalMinutes: cur.total,
        socialMinutes: cur.social,
        metaMinutes: cur.meta,
        nightMinutes: cur.night,
        prevDistractionMinutes: prevStatus === 'COMPLETE' ? prv.distraction : null,
        apps: cur.apps,
      },
      dontBelieveCount: dontBelieve,
    };
  }
}
