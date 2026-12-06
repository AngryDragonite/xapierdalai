import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import type { ScreenTimeVisibility, Visibility } from '../shared';
import type { GoalForPrivacy, ScreenTimeDayForPrivacy } from './privacy';
import { dayCompleteness, goalFractionInPeriod } from './rankings';
import type { GoalForRanking, ScreenTimeSyncRow } from './rankings';
import { dateKeyToDbDate, dbDateToKey, localDateKey, zonedStartOfDay, addDays } from './time';
import { DEFAULT_TIMEZONE } from './social.config';

export interface GoalRow {
  id: string;
  userId: string;
  title: string;
  visibility: Visibility;
  status: string;
  ranking: GoalForRanking;
}

export interface UserScreenTimeData {
  syncs: ScreenTimeSyncRow[];
  days: ScreenTimeDayForPrivacy[];
  distractionMsByDay: Record<string, number>;
}

export interface UserSocialSettings {
  tauntsEnabled: boolean;
  groupRoastOptIn: boolean;
  trackingConsent: boolean;
  screenTimeVisibility: ScreenTimeVisibility;
  timezone: string;
}

/** Defaults mirror the Prisma defaults when a settings row doesn't exist yet. */
export const DEFAULT_SOCIAL_SETTINGS: UserSocialSettings = {
  tauntsEnabled: true,
  groupRoastOptIn: true,
  trackingConsent: false,
  screenTimeVisibility: 'TOTALS_ONLY',
  timezone: DEFAULT_TIMEZONE,
};

/** Read-only loaders of other domains' tables (goals, screen time, settings) for social features. */
@Injectable()
export class SocialDataService {
  constructor(private readonly prisma: PrismaService) {}

  async settings(userIds: string[]): Promise<Map<string, UserSocialSettings>> {
    const rows = await this.prisma.userSettings.findMany({ where: { userId: { in: userIds } } });
    const out = new Map<string, UserSocialSettings>();
    for (const id of userIds) {
      const r = rows.find((x) => x.userId === id);
      out.set(
        id,
        r
          ? {
              tauntsEnabled: r.tauntsEnabled,
              groupRoastOptIn: r.groupRoastOptIn,
              trackingConsent: r.trackingConsent,
              screenTimeVisibility: r.screenTimeVisibility as ScreenTimeVisibility,
              timezone: r.timezone || DEFAULT_TIMEZONE,
            }
          : { ...DEFAULT_SOCIAL_SETTINGS },
      );
    }
    return out;
  }

  /**
   * Goals of users with the state needed for a period ending at endInstant.
   * Target comes from the GoalVersion valid at the period end (spec §19.1), cycles carry their frozen target.
   */
  async goalsForPeriod(userIds: string[], startInstant: Date, endInstant: Date): Promise<GoalRow[]> {
    if (!userIds.length) return [];
    const goals = await this.prisma.goal.findMany({
      where: {
        userId: { in: userIds },
        createdAt: { lt: endInstant },
        OR: [{ deletedAt: null }, { deletedAt: { gte: startInstant } }],
      },
      include: {
        cycles: true,
        checkpoints: true,
        versions: { where: { validFrom: { lt: endInstant } }, orderBy: { validFrom: 'desc' }, take: 1 },
        progress: { where: { kind: 'VALUE_ADDED', occurredAt: { lt: endInstant } } },
      },
    });
    return goals.map((g) => {
      const snap = (g.versions[0]?.snapshot ?? null) as { targetValue?: unknown } | null;
      const snapTarget = snap && typeof snap.targetValue === 'number' ? snap.targetValue : null;
      const value = g.progress.filter((p) => !p.revertedAt || p.revertedAt.getTime() >= endInstant.getTime()).reduce((s, p) => s + (p.value ?? 0), 0);
      return {
        id: g.id,
        userId: g.userId,
        title: g.title,
        visibility: g.visibility as Visibility,
        status: g.status,
        ranking: {
          id: g.id,
          type: g.type,
          createdAt: g.createdAt,
          deletedAt: g.deletedAt,
          completedAt: g.completedAt,
          targetAtPeriod: snapTarget ?? g.targetValue ?? null,
          cycles: g.cycles.map((c) => ({
            periodStart: dbDateToKey(c.periodStart),
            periodEnd: dbDateToKey(c.periodEnd),
            target: c.target,
            achieved: c.achieved,
            completed: c.completed,
            dataComplete: c.dataComplete,
          })),
          checkpoints: g.checkpoints.map((c) => ({ weight: c.weight, completedAt: c.completedAt, deletedAt: c.deletedAt })),
          valueUpToEnd: value,
        },
      };
    });
  }

  /** Active goals of a user with their current progress (0..1) – input for privacy filters. */
  async currentGoalsForPrivacy(userId: string, tz: string, now = new Date()): Promise<GoalForPrivacy[]> {
    const today = localDateKey(now, tz);
    const end = zonedStartOfDay(addDays(today, 1), tz);
    const rows = await this.goalsForPeriod([userId], zonedStartOfDay(today, tz), end);
    return rows
      .filter((g) => g.status === 'ACTIVE' && !g.ranking.deletedAt)
      .map((g) => ({ id: g.id, title: g.title, visibility: g.visibility, progress: goalFractionInPeriod(g.ranking, today, today, end) ?? 0 }));
  }

  /** Titles of the user's PRIVATE goals – used only to check AI output for leaks, never sent anywhere. */
  async privateGoalTitles(userId: string): Promise<string[]> {
    const rows = await this.prisma.goal.findMany({ where: { userId, visibility: 'PRIVATE' }, select: { title: true } });
    return rows.map((r) => r.title);
  }

  /** Screen time per user for date keys [startKey, endKey] (user-local dates as uploaded). */
  async screenTime(userIds: string[], startKey: string, endKey: string): Promise<Map<string, UserScreenTimeData>> {
    const out = new Map<string, UserScreenTimeData>();
    if (!userIds.length) return out;
    const range = { gte: dateKeyToDbDate(startKey), lte: dateKeyToDbDate(endKey) };
    const [syncs, daily, apps] = await Promise.all([
      this.prisma.screenTimeSync.findMany({ where: { userId: { in: userIds }, date: range } }),
      this.prisma.screenTimeDaily.findMany({ where: { userId: { in: userIds }, date: range } }),
      this.prisma.monitoredApp.findMany({ where: { userId: { in: userIds } } }),
    ]);
    for (const userId of userIds) {
      const userApps = apps.filter((a) => a.userId === userId);
      const label = (pkg: string) => userApps.find((a) => a.packageName === pkg)?.label ?? pkg;
      const distraction = new Set(userApps.filter((a) => a.countsAsDistraction).map((a) => a.packageName));
      const userSyncs: ScreenTimeSyncRow[] = syncs.filter((s) => s.userId === userId).map((s) => ({ date: dbDateToKey(s.date), permissionGranted: s.permissionGranted, complete: s.complete }));
      const userDaily = daily.filter((d) => d.userId === userId);
      const days: ScreenTimeDayForPrivacy[] = [];
      const distractionMsByDay: Record<string, number> = {};
      for (let k = startKey; k <= endKey; k = addDays(k, 1)) {
        const rows = userDaily.filter((d) => dbDateToKey(d.date) === k);
        const perApp = new Map<string, number>();
        for (const r of rows) perApp.set(r.packageName, (perApp.get(r.packageName) ?? 0) + r.foregroundMs);
        // only monitored apps are reported; TODO(spec §10/§16): different app sets per user
        const monitored = [...perApp.entries()].filter(([pkg]) => userApps.some((a) => a.packageName === pkg));
        days.push({
          date: k,
          completeness: dayCompleteness(userSyncs.filter((s) => s.date === k)),
          totalMs: monitored.reduce((s, [, ms]) => s + ms, 0),
          apps: monitored.map(([pkg, ms]) => ({ packageName: pkg, label: label(pkg), foregroundMs: ms })),
        });
        distractionMsByDay[k] = [...perApp.entries()].filter(([pkg]) => distraction.has(pkg)).reduce((s, [, ms]) => s + ms, 0);
      }
      out.set(userId, { syncs: userSyncs, days, distractionMsByDay });
    }
    return out;
  }
}
