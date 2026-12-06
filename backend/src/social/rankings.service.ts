import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import type { RankingDto, RankingType } from '../shared';
import { SocialGraphService } from './social-graph.service';
import { SocialDataService } from './social-data.service';
import { completionPercent, computeRanking, improvementMetric, membershipOverlaps, screenTimeMetric } from './rankings';
import type { ComputedEntry, MemberMetric } from './rankings';
import { badRequest, notFound } from './errors';
import { addDays, dateKeysBetween, dateKeyToDbDate, isDateKey, isMonday, localDateKey, mondayOf, weekPeriod } from './time';
import type { Period } from './time';
import { DEFAULT_TIMEZONE } from './social.config';

export const RANKING_TYPES: RankingType[] = ['COMPLETION', 'XP', 'STREAK', 'SCREEN_TIME', 'IMPROVEMENT'];

/**
 * Group rankings (spec §16). Week = Monday..Sunday in Group.timezone (TODO(spec §16): provisional).
 * Closed weeks are cached in RankingSnapshot (frozen: later edits cannot change a closed week – spec §19.1).
 * STREAK is not period-bound (current global streak) → never cached.
 */
@Injectable()
export class RankingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly graph: SocialGraphService,
    private readonly data: SocialDataService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  async get(me: string, groupId: string, typeRaw: unknown, periodStartRaw: unknown, now = new Date()): Promise<RankingDto> {
    const type = (typeof typeRaw === 'string' ? typeRaw : 'COMPLETION') as RankingType;
    if (!RANKING_TYPES.includes(type)) throw badRequest('Invalid ranking type');
    const mine = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId: me } } });
    if (!mine || mine.leftAt) throw notFound('GROUP_NOT_FOUND', 'Group not found');
    const group = await this.prisma.group.findUnique({ where: { id: groupId } });
    if (!group) throw notFound('GROUP_NOT_FOUND', 'Group not found');
    const tz = group.timezone || DEFAULT_TIMEZONE;

    const currentMonday = mondayOf(localDateKey(now, tz));
    let monday = currentMonday;
    if (periodStartRaw !== undefined && periodStartRaw !== '') {
      if (!isDateKey(periodStartRaw) || !isMonday(periodStartRaw)) throw badRequest('periodStart must be a Monday (YYYY-MM-DD)');
      if (periodStartRaw > currentMonday) throw badRequest('periodStart is in the future');
      monday = periodStartRaw;
    }
    const period = weekPeriod(monday, tz);
    const closed = period.endInstant.getTime() <= now.getTime();

    let computed: ComputedEntry[] | null = null;
    if (closed && type !== 'STREAK') {
      const snap = await this.prisma.rankingSnapshot.findUnique({ where: { groupId_type_periodStart: { groupId, type, periodStart: dateKeyToDbDate(monday) } } });
      if (snap) computed = snap.entries as unknown as ComputedEntry[];
    }
    if (!computed) {
      computed = await this.compute(groupId, type, period, now, tz);
      if (closed && type !== 'STREAK') {
        const key = { groupId_type_periodStart: { groupId, type, periodStart: dateKeyToDbDate(monday) } };
        await this.prisma.rankingSnapshot
          .upsert({ where: key, create: { groupId, type, periodStart: dateKeyToDbDate(monday), entries: computed as unknown as Prisma.InputJsonValue }, update: {} })
          .catch(() => undefined);
      }
    }
    const users = await this.graph.publicUsers(computed.map((e) => e.userId), groupId);
    return {
      groupId,
      type,
      periodStart: period.startKey,
      periodEnd: period.endKey,
      entries: computed.map((e) => ({ user: users.get(e.userId)!, position: e.position, score: e.score, status: e.status })),
    };
  }

  /** Members whose membership interval overlaps the period (mid-week joiners/leavers included). */
  async periodMembers(groupId: string, period: Period): Promise<string[]> {
    const rows = await this.prisma.groupMember.findMany({ where: { groupId } });
    return rows.filter((m) => membershipOverlaps(m, period.startInstant, period.endInstant)).map((m) => m.userId);
  }

  async compute(groupId: string, type: RankingType, period: Period, now: Date, tz: string): Promise<ComputedEntry[]> {
    const members = await this.periodMembers(groupId, period);
    if (!members.length) return [];
    let metrics: MemberMetric[];
    switch (type) {
      case 'COMPLETION':
        metrics = await this.completionMetrics(members, period);
        break;
      case 'IMPROVEMENT': {
        const prev = weekPeriod(addDays(period.startKey, -7), tz);
        const [cur, before] = await Promise.all([this.completionMetrics(members, period), this.completionMetrics(members, prev)]);
        metrics = members.map((u) => improvementMetric(u, cur.find((m) => m.userId === u)?.value ?? null, before.find((m) => m.userId === u)?.value ?? null));
        break;
      }
      case 'XP': {
        // TODO(spec §12/§16): XP vs ranking points – raw XP from ledger by user-local dayKey
        const rows = await this.prisma.xpLedgerEntry.groupBy({
          by: ['userId'],
          where: { userId: { in: members }, dayKey: { gte: period.startKey, lte: period.endKey } },
          _sum: { amount: true },
        });
        metrics = members.map((u) => ({ userId: u, status: 'OK', value: rows.find((r) => r.userId === u)?._sum.amount ?? 0 }));
        break;
      }
      case 'STREAK': {
        // TODO(spec §16): current global streak, not period-bound
        const stats = await Promise.all(members.map((u) => this.gamification.getProfileStats(u)));
        metrics = members.map((u, i) => ({ userId: u, status: 'OK', value: stats[i].globalStreak }));
        break;
      }
      case 'SCREEN_TIME':
        metrics = await this.screenTimeMetrics(members, period, now, tz);
        break;
    }
    return computeRanking(type, metrics);
  }

  async completionMetrics(members: string[], period: Period): Promise<MemberMetric[]> {
    const goals = await this.data.goalsForPeriod(members, period.startInstant, period.endInstant);
    // TODO(spec §16/§6): private goals included as numbers only (never named) – PROVISIONAL_INCLUDE_PRIVATE_GOALS_IN_RANKINGS
    return members.map((u) => {
      const v = completionPercent(
        goals.filter((g) => g.userId === u && g.status !== 'SUSPENDED').map((g) => g.ranking),
        period.startKey,
        period.endKey,
        period.startInstant,
        period.endInstant,
      );
      return v === null ? { userId: u, status: 'INCOMPLETE_DATA', value: null } : { userId: u, status: 'OK', value: v };
    });
  }

  async screenTimeMetrics(members: string[], period: Period, now: Date, tz: string): Promise<MemberMetric[]> {
    // running week: only fully passed days are judged (today is partial by nature)
    const today = localDateKey(now, tz);
    const lastDay = period.endKey < today ? period.endKey : addDays(today, -1);
    const evaluated = lastDay >= period.startKey ? dateKeysBetween(period.startKey, lastDay) : [];
    const [settings, st] = await Promise.all([this.data.settings(members), this.data.screenTime(members, period.startKey, period.endKey)]);
    return members.map((u) => {
      const s = settings.get(u)!;
      const d = st.get(u) ?? { syncs: [], days: [], distractionMsByDay: {} };
      return screenTimeMetric({
        userId: u,
        visibility: s.screenTimeVisibility,
        trackingConsent: s.trackingConsent,
        evaluatedDays: evaluated,
        syncs: d.syncs,
        distractionMsByDay: d.distractionMsByDay,
      });
    });
  }
}
