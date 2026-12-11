import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../../common/prisma.service';
import { GamificationService } from '../../gamification/gamification.service';
import { dayKeyToDate, localParts, localToUtc } from '../../notifications/local-time';
import type { DataCompleteness, Gender, NotificationTrigger, Personality, RoastLevel } from '../../shared';
import { effectiveRoastLevel, isMinorUser } from '../../users/age';
import { PROVISIONAL_RECENT_MESSAGES_IN_CONTEXT } from '../ai.config';

export interface UserAiProfile {
  userId: string;
  personality: Personality;
  /** effective level – capped for minors (MINOR_MAX_ROAST_LEVEL) */
  roastLevel: RoastLevel;
  timezone: string;
  /** grammatical gender for Polish forms; null = unknown → gender-neutral phrasing */
  gender: Gender | null;
}

export interface GoalFact {
  title: string;
  type: string;
  /** 0..100, null when not derivable (always null for SCREEN_TIME_LIMIT – see limitToday) */
  progressPercent: number | null;
  /** SCREEN_TIME_LIMIT only: usage today vs the limit – success = staying UNDER the limit */
  limitToday?: { usedMinutes: number; limitMinutes: number; exceeded: boolean };
  /** weekly/monthly goals: where we are in the period (low progress early in the period is normal) */
  period?: { unit: 'WEEK' | 'MONTH'; day: number; daysInPeriod: number };
  openCheckpoints: string[];
  deadlineInDays: number | null;
  overdue: boolean;
  streak: number;
}

export interface ScreenTimeFact {
  completeness: DataCompleteness;
  distractionMinutes: number;
  apps: { label: string; minutes: number; limitMinutes: number | null; exceeded: boolean }[];
}

/** LIMITED fact set sent to the model (spec §9, §21). Only the user's own data. */
export interface UserFacts {
  localTime: string;
  isRestDay: boolean;
  level: number;
  rank: string;
  globalStreak: number;
  activeGoalsCount: number;
  restingGoalsCount: number;
  goals: GoalFact[];
  progressEntriesToday: number;
  screenTimeToday: ScreenTimeFact | null;
  exceededLimits: { label: string; usedMinutes: number; limitMinutes: number }[];
  trigger: NotificationTrigger | null;
  event: Record<string, unknown> | null;
  /** previous messages – NOT facts, only to avoid repetition */
  avoidRepeating: string[];
}

export interface BuiltContext {
  profile: UserAiProfile;
  facts: UserFacts;
  /** other users' names – must never appear in a personal message */
  forbiddenStrings: string[];
  /** helper values for trigger detection (not sent to the model) */
  localMinute: number;
  dayKey: string;
}

const MAX_GOALS_IN_CONTEXT = 8; // TODO(spec §9): limit of context size
const MAX_OPEN_CHECKPOINTS = 3;

export function clampLevel(n: number | null | undefined): RoastLevel {
  const v = Math.round(Number(n ?? 2));
  return (v < 1 ? 1 : v > 5 ? 5 : v) as RoastLevel;
}

export function completenessFromSyncs(syncs: { permissionGranted: boolean; complete: boolean }[]): DataCompleteness {
  if (!syncs.length) return 'MISSING';
  if (!syncs.some((s) => s.permissionGranted)) return 'NO_PERMISSION';
  return syncs.some((s) => s.permissionGranted && s.complete) ? 'COMPLETE' : 'PARTIAL';
}

@Injectable()
export class AiContextBuilder {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  async loadProfile(userId: string): Promise<UserAiProfile | null> {
    const [s, u] = await Promise.all([
      this.prisma.userSettings.findUnique({ where: { userId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { declaredAge: true, declaredAgeAt: true, gender: true } }),
    ]);
    if (!s) return null;
    const minor = u ? isMinorUser(u, new Date()) : false;
    return {
      userId,
      personality: s.personality as Personality,
      roastLevel: effectiveRoastLevel(clampLevel(s.roastLevel), minor),
      timezone: s.timezone,
      gender: (u?.gender as Gender | null | undefined) ?? null,
    };
  }

  async build(
    userId: string,
    opts: { trigger?: NotificationTrigger | null; event?: Record<string, unknown> | null; now?: Date } = {},
  ): Promise<BuiltContext | null> {
    const profile = await this.loadProfile(userId);
    if (!profile) return null;
    const now = opts.now ?? new Date();
    const lp = localParts(now, profile.timezone);
    const today = dayKeyToDate(lp.dayKey);
    const dayStartUtc = localToUtc(lp.dayKey, 0, profile.timezone);

    const [stats, goals, restDays, streaks, progressToday, apps, stRows, syncs, recent] = await Promise.all([
      this.gamification.getProfileStats(userId),
      this.prisma.goal.findMany({
        where: { userId, status: 'ACTIVE', deletedAt: null },
        include: {
          checkpoints: { where: { deletedAt: null }, orderBy: { order: 'asc' } },
          cycles: { where: { periodStart: { lte: today }, periodEnd: { gte: today } } },
        },
        orderBy: [{ deadline: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.restDay.findMany({ where: { userId, date: today } }),
      this.prisma.streak.findMany({ where: { userId } }),
      this.prisma.progressEntry.count({ where: { userId, occurredAt: { gte: dayStartUtc }, revertedAt: null } }),
      this.prisma.monitoredApp.findMany({ where: { userId } }),
      this.prisma.screenTimeDaily.findMany({ where: { userId, date: today } }),
      this.prisma.screenTimeSync.findMany({ where: { userId, date: today } }),
      this.prisma.aiMessage.findMany({
        where: { userId, sentAt: { not: null }, kind: { in: ['NOTIFICATION', 'DASHBOARD_COMMENT', 'SCREEN_TIME_COMMENT'] } },
        orderBy: { createdAt: 'desc' },
        take: PROVISIONAL_RECENT_MESSAGES_IN_CONTEXT,
        select: { content: true },
      }),
    ]);

    const wholeDayRest = restDays.some((r) => r.goalId === null);
    const restingGoalIds = new Set(restDays.filter((r) => r.goalId).map((r) => r.goalId as string));
    for (const g of goals) if (g.restWeekdays.includes(lp.weekday)) restingGoalIds.add(g.id);
    const goalStreak = new Map(streaks.filter((s) => s.goalId).map((s) => [s.goalId as string, s.current]));

    // Rest days (spec §9, §13): goals resting today are excluded from "not done" facts.
    const activeToday = wholeDayRest ? [] : goals.filter((g) => !restingGoalIds.has(g.id));
    const goalFacts: GoalFact[] = activeToday.slice(0, MAX_GOALS_IN_CONTEXT).map((g) => {
      const cps = g.checkpoints;
      const cycle = g.cycles[0];
      let progressPercent: number | null = null;
      const isLimit = g.type === 'SCREEN_TIME_LIMIT';
      if (cps.length) progressPercent = Math.round((cps.filter((c) => c.completedAt).length / cps.length) * 100);
      else if (cycle && cycle.target > 0 && !isLimit) progressPercent = Math.min(100, Math.round((cycle.achieved / cycle.target) * 100));
      const limitToday =
        isLimit && cycle ? { usedMinutes: Math.round(cycle.achieved), limitMinutes: Math.round(cycle.target), exceeded: cycle.achieved > cycle.target } : undefined;
      const days = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);
      const period =
        cycle && (g.recurrencePeriod === 'WEEK' || g.recurrencePeriod === 'MONTH')
          ? { unit: g.recurrencePeriod, day: days(cycle.periodStart, today) + 1, daysInPeriod: days(cycle.periodStart, cycle.periodEnd) + 1 }
          : undefined;
      const deadlineInDays = g.deadline ? Math.ceil((g.deadline.getTime() - now.getTime()) / 86_400_000) : null;
      return {
        title: g.title,
        type: g.type,
        progressPercent,
        openCheckpoints: cps.filter((c) => !c.completedAt).slice(0, MAX_OPEN_CHECKPOINTS).map((c) => c.title),
        deadlineInDays,
        overdue: deadlineInDays !== null && deadlineInDays < 0,
        streak: goalStreak.get(g.id) ?? 0,
        ...(limitToday ? { limitToday } : {}),
        ...(period ? { period } : {}),
      };
    });

    // Screen time – only apps the user marked as distraction, or with a user-set limit (spec §10).
    let screenTimeToday: ScreenTimeFact | null = null;
    const exceededLimits: UserFacts['exceededLimits'] = [];
    if (apps.length) {
      const completeness = completenessFromSyncs(syncs);
      const msByPkg = new Map<string, number>();
      for (const r of stRows) msByPkg.set(r.packageName, (msByPkg.get(r.packageName) ?? 0) + r.foregroundMs);
      const appFacts: ScreenTimeFact['apps'] = [];
      let distractionMinutes = 0;
      for (const a of apps) {
        if (!a.countsAsDistraction && a.dailyLimitMinutes == null) continue;
        const minutes = Math.round((msByPkg.get(a.packageName) ?? 0) / 60_000);
        const exceeded = a.dailyLimitMinutes != null && minutes > a.dailyLimitMinutes;
        if (a.countsAsDistraction) distractionMinutes += minutes;
        if (completeness !== 'MISSING' && completeness !== 'NO_PERMISSION') {
          appFacts.push({ label: a.label, minutes, limitMinutes: a.dailyLimitMinutes, exceeded });
          if (exceeded) exceededLimits.push({ label: a.label, usedMinutes: minutes, limitMinutes: a.dailyLimitMinutes! });
        }
      }
      screenTimeToday = {
        completeness,
        distractionMinutes: completeness === 'MISSING' || completeness === 'NO_PERMISSION' ? 0 : distractionMinutes,
        apps: appFacts.sort((x, y) => y.minutes - x.minutes).slice(0, 6),
      };
    }

    const facts: UserFacts = {
      localTime: `${String(Math.floor(lp.minuteOfDay / 60)).padStart(2, '0')}:${String(lp.minuteOfDay % 60).padStart(2, '0')}`,
      isRestDay: wholeDayRest,
      level: stats.level,
      rank: stats.rank,
      globalStreak: stats.globalStreak,
      activeGoalsCount: activeToday.length,
      restingGoalsCount: goals.length - activeToday.length,
      goals: goalFacts,
      progressEntriesToday: progressToday,
      screenTimeToday,
      exceededLimits,
      trigger: opts.trigger ?? null,
      event: opts.event && Object.keys(opts.event).length ? opts.event : null,
      avoidRepeating: recent.map((m) => m.content),
    };

    return { profile, facts, forbiddenStrings: await this.otherUsernames(userId), localMinute: lp.minuteOfDay, dayKey: lp.dayKey };
  }

  /** Names of friends / group co-members – must not leak into personal messages. */
  async otherUsernames(userId: string): Promise<string[]> {
    const [friends, memberships] = await Promise.all([
      this.prisma.friendship.findMany({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }] }, take: 200 }),
      this.prisma.groupMember.findMany({ where: { userId, leftAt: null }, select: { groupId: true } }),
    ]);
    const ids = new Set<string>();
    friends.forEach((f) => ids.add(f.requesterId === userId ? f.addresseeId : f.requesterId));
    if (memberships.length) {
      const co = await this.prisma.groupMember.findMany({
        where: { groupId: { in: memberships.map((m) => m.groupId) }, leftAt: null },
        select: { userId: true },
        take: 500,
      });
      co.forEach((m) => ids.add(m.userId));
    }
    ids.delete(userId);
    if (!ids.size) return [];
    const users = await this.prisma.user.findMany({ where: { id: { in: [...ids] } }, select: { username: true } });
    return users.map((u) => u.username);
  }
}
