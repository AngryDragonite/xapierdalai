import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import type { RewardsDto, Personality, LegendaryPraiseDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { ActivityService } from '../social/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AchievementsService } from './achievements.service';
import { AntiCheatService, isUniqueViolation } from './anti-cheat.service';
import { StreakService } from './streak.service';
import {
  PROVISIONAL_DAILY_XP_CAP,
  PROVISIONAL_LEGENDARY_PRAISE_LEVEL,
  PROVISIONAL_LEVEL_NEVER_DECREASES,
  PROVISIONAL_LONG_TERM_GOAL_MIN_DAYS,
  PROVISIONAL_PER_GOAL_DAILY_XP_CAP,
  PROVISIONAL_REVERT_XP_ON_UNDO,
  PROVISIONAL_STREAK_BONUS,
  PROVISIONAL_XP_RULES,
  type XpSource,
} from './gamification.config';
import { LEGENDARY_PRAISE_TEXTS } from './legendary-praise.texts';
import { levelForXp, levelProgress, rankForLevel as rankForLevelFn } from './levels';
import { dayKey, safeTz } from './time.util';
import type { AchievementCode } from './achievements.catalogue';

/**
 * CONTRACT (owner: backend-gamification agent). Signatures are relied upon by GoalsModule,
 * UsersModule and others – keep them stable.
 */
export type GamificationEvent =
  | { kind: 'CHECKPOINT_DONE'; userId: string; goalId: string; checkpointId: string; progressEntryId: string }
  | { kind: 'CHECKPOINT_UNDONE'; userId: string; goalId: string; checkpointId: string; progressEntryId: string; revertsEntryId: string }
  | { kind: 'VALUE_ADDED'; userId: string; goalId: string; value: number; progressEntryId: string }
  | { kind: 'CYCLE_COMPLETED'; userId: string; goalId: string; cycleId: string }
  | { kind: 'GOAL_COMPLETED'; userId: string; goalId: string; progressEntryId: string }
  | { kind: 'GOAL_UNCOMPLETED'; userId: string; goalId: string; progressEntryId: string; revertsEntryId: string }
  | { kind: 'GOAL_CREATED'; userId: string; goalId: string }
  | { kind: 'GOAL_DELETED'; userId: string; goalId: string };

export interface ProfileStats {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  rank: string;
  globalStreak: number;
  longestGlobalStreak: number;
  legendaryPraiseUnlocked: boolean;
}

export const EMPTY_REWARDS: RewardsDto = {
  xpGained: 0,
  xpCapped: false,
  leveledUp: false,
  newLevel: null,
  newRank: null,
  achievementsUnlocked: [],
  legendaryPraise: null,
};

/** One XP award candidate. dedupeKey is deterministic → ledger unique index makes it idempotent. */
interface XpCandidate {
  source: XpSource;
  amount: number;
  goalId: string;
  sourceType: 'PROGRESS_ENTRY' | 'CYCLE';
  sourceId: string;
  dedupeKey: string;
}

export interface LedgerResult {
  xpGained: number;
  xpCapped: boolean;
  oldLevel: number;
  newLevel: number;
  xp: number;
  legendaryPraiseAt: Date | null;
}

/** Ledger key suffix used to attribute XP to a goal for the per-goal daily cap. */
const goalTag = (goalId: string) => `@goal:${goalId}`;

/** Deterministic dedupe keys (spec §19.1/§19.2). */
export const DedupeKeys = {
  /** a checkpoint gives XP at most once EVER (undo/redo included) */
  checkpoint: (checkpointId: string, goalId: string) => `checkpoint:${checkpointId}${goalTag(goalId)}`,
  value: (progressEntryId: string, goalId: string) => `value:${progressEntryId}${goalTag(goalId)}`,
  cycle: (cycleId: string, goalId: string) => `cycle:${cycleId}${goalTag(goalId)}`,
  streakBonus: (cycleId: string, goalId: string) => `streak-bonus:${cycleId}${goalTag(goalId)}`,
  /** a goal completion gives XP at most once per goal */
  goalCompleted: (goalId: string) => `goal-completed:${goalId}${goalTag(goalId)}`,
  longTermBonus: (goalId: string) => `long-term:${goalId}${goalTag(goalId)}`,
  revert: (revertsEntryId: string) => `revert:${revertsEntryId}`,
};

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => ActivityService)) private readonly activity: ActivityService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    private readonly achievements: AchievementsService,
    private readonly streaks: StreakService,
    private readonly antiCheat: AntiCheatService,
  ) {}

  /**
   * Called by GoalsService AFTER the progress entry is committed. Must be idempotent per progressEntryId.
   * Never throws: a gamification failure must not break progress recording (rewards are then empty; a replay
   * of the same event can still award, as every award is keyed by a deterministic dedupeKey).
   */
  async onEvent(event: GamificationEvent): Promise<RewardsDto> {
    try {
      return await this.handle(event);
    } catch (err) {
      this.logger.error(`onEvent ${event.kind} failed: ${(err as Error).message}`, (err as Error).stack);
      return { ...EMPTY_REWARDS, achievementsUnlocked: [] };
    }
  }

  private async handle(event: GamificationEvent, now = new Date()): Promise<RewardsDto> {
    const { userId } = event;
    const settings = await this.prisma.userSettings.findUnique({ where: { userId }, select: { timezone: true, personality: true } });
    const tz = safeTz(settings?.timezone);
    const today = dayKey(now, tz);

    await this.antiCheat.inspect(event, tz, now);

    const candidates: XpCandidate[] = [];
    const achievementCodes: AchievementCode[] = [];
    const unlocked: string[] = [];
    let revertEntryId: string | null = null;
    let evaluateGlobal = false;

    switch (event.kind) {
      case 'GOAL_CREATED':
      case 'GOAL_DELETED':
        // spec §19.2: no XP for creating/deleting goals – only churn detection (done in inspect()).
        return { ...EMPTY_REWARDS, achievementsUnlocked: [] };

      case 'CHECKPOINT_DONE':
        candidates.push(this.candidate('CHECKPOINT', event.goalId, 'PROGRESS_ENTRY', event.progressEntryId, DedupeKeys.checkpoint(event.checkpointId, event.goalId)));
        achievementCodes.push('FIRST_CHECKPOINT');
        evaluateGlobal = true;
        break;

      case 'VALUE_ADDED':
        if (Number.isFinite(event.value) && event.value > 0) {
          candidates.push(this.candidate('VALUE_PROGRESS', event.goalId, 'PROGRESS_ENTRY', event.progressEntryId, DedupeKeys.value(event.progressEntryId, event.goalId)));
        }
        evaluateGlobal = true;
        break;

      case 'CYCLE_COMPLETED': {
        candidates.push(this.candidate('CYCLE_COMPLETED', event.goalId, 'CYCLE', event.cycleId, DedupeKeys.cycle(event.cycleId, event.goalId)));
        const streak = await this.streaks.onCycleCompleted(userId, event.goalId, event.cycleId);
        unlocked.push(...streak.achievements);
        const bonus = streakBonus(streak.current);
        if (bonus > 0) {
          candidates.push({ ...this.candidate('STREAK_BONUS', event.goalId, 'CYCLE', event.cycleId, DedupeKeys.streakBonus(event.cycleId, event.goalId)), amount: bonus });
        }
        evaluateGlobal = true;
        break;
      }

      case 'GOAL_COMPLETED': {
        candidates.push(this.candidate('GOAL_COMPLETED', event.goalId, 'PROGRESS_ENTRY', event.progressEntryId, DedupeKeys.goalCompleted(event.goalId)));
        achievementCodes.push('FIRST_GOAL_COMPLETED');
        const goal = await this.prisma.goal.findUnique({ where: { id: event.goalId }, select: { createdAt: true, visibility: true } });
        if (goal && isLongTerm(goal.createdAt, now)) {
          candidates.push(this.candidate('LONG_TERM_GOAL_BONUS', event.goalId, 'PROGRESS_ENTRY', event.progressEntryId, DedupeKeys.longTermBonus(event.goalId)));
          achievementCodes.push('LONG_TERM_GOAL');
        }
        evaluateGlobal = true;
        break;
      }

      case 'CHECKPOINT_UNDONE':
      case 'GOAL_UNCOMPLETED':
        // TODO(spec §12 "korekta po cofnięciu"): provisional – see PROVISIONAL_REVERT_XP_ON_UNDO.
        if (PROVISIONAL_REVERT_XP_ON_UNDO) revertEntryId = event.revertsEntryId;
        break;
    }

    const ledger = await this.applyLedger(userId, today, candidates, revertEntryId);

    // Long-term goal activity: published only when its completion XP was newly awarded (once per goal).
    if (event.kind === 'GOAL_COMPLETED' && ledger.newlyAwarded.has(DedupeKeys.longTermBonus(event.goalId))) {
      await this.activity.publish(userId, 'LONG_GOAL_DONE', {}, event.goalId);
    }

    if (evaluateGlobal) unlocked.push(...(await this.streaks.onProgress(userId, tz, now)));

    const rewards: RewardsDto = {
      xpGained: ledger.xpGained,
      xpCapped: ledger.xpCapped,
      leveledUp: ledger.newLevel > ledger.oldLevel,
      newLevel: null,
      newRank: null,
      achievementsUnlocked: [],
      legendaryPraise: null,
    };

    if (rewards.leveledUp) {
      const rank = this.rankForLevel(ledger.newLevel);
      rewards.newLevel = ledger.newLevel;
      rewards.newRank = rank;
      const rankChanged = rank !== this.rankForLevel(ledger.oldLevel);
      await this.activity.publish(userId, 'LEVEL_UP', { level: ledger.newLevel, rank });
      await this.notifications.onUserEvent(userId, 'LEVEL_UP', { level: ledger.newLevel, rank, rankChanged });
      achievementCodes.push(...this.achievements.levelCodes(ledger.newLevel));
    }

    if (ledger.newLevel >= PROVISIONAL_LEGENDARY_PRAISE_LEVEL && !ledger.legendaryPraiseAt) {
      rewards.legendaryPraise = await this.unlockLegendary(userId, (settings?.personality as Personality | undefined) ?? 'TRAINER', now);
      if (rewards.legendaryPraise) achievementCodes.push('LEGENDARY_PRAISE');
    }

    unlocked.push(...(await this.achievements.unlockAll(userId, achievementCodes)));
    rewards.achievementsUnlocked = [...new Set(unlocked)];
    return rewards;
  }

  private candidate(source: XpSource, goalId: string, sourceType: XpCandidate['sourceType'], sourceId: string, dedupeKey: string): XpCandidate {
    return { source, amount: PROVISIONAL_XP_RULES[source].amount, goalId, sourceType, sourceId, dedupeKey };
  }

  /**
   * Writes XP ledger entries + updates UserStats.xp/level atomically in one transaction.
   * The UserStats row is locked (SELECT … FOR UPDATE) so concurrent awards for one user are serialised and
   * cap/dedupe checks are reliable. A unique violation on dedupeKey (race) aborts the tx → no double award.
   */
  async applyLedger(
    userId: string,
    today: string,
    candidates: XpCandidate[],
    revertEntryId: string | null,
  ): Promise<LedgerResult & { newlyAwarded: Set<string> }> {
    const newlyAwarded = new Set<string>();
    const run = async (tx: PrismaTx) => {
      await tx.userStats.upsert({ where: { userId }, create: { userId }, update: {} });
      await tx.$queryRaw`SELECT "userId" FROM "UserStats" WHERE "userId" = ${userId} FOR UPDATE`;
      const stats = await tx.userStats.findUnique({ where: { userId } });
      const oldXp = stats?.xp ?? 0;
      const oldLevel = stats?.level ?? 1;
      let gained = 0;
      let capped = false;

      if (candidates.length) {
        const todays = await tx.xpLedgerEntry.findMany({
          where: { userId, dayKey: today, amount: { gt: 0 } },
          select: { amount: true, reason: true, dedupeKey: true },
        });
        let dailyUsed = todays.filter((e) => PROVISIONAL_XP_RULES[e.reason as XpSource]?.dailyCapped).reduce((a, e) => a + e.amount, 0);
        const perGoalUsed = new Map<string, number>();
        const goalUsed = (goalId: string) => {
          if (!perGoalUsed.has(goalId)) {
            perGoalUsed.set(
              goalId,
              todays
                .filter((e) => PROVISIONAL_XP_RULES[e.reason as XpSource]?.perGoalCapped && e.dedupeKey.endsWith(goalTag(goalId)))
                .reduce((a, e) => a + e.amount, 0),
            );
          }
          return perGoalUsed.get(goalId) as number;
        };

        for (const c of candidates) {
          const exists = await tx.xpLedgerEntry.findUnique({ where: { dedupeKey: c.dedupeKey }, select: { id: true } });
          if (exists) continue; // idempotent replay / undo-redo of the same checkpoint
          const rule = PROVISIONAL_XP_RULES[c.source];
          let amount = c.amount;
          if (rule.dailyCapped) amount = Math.min(amount, Math.max(0, PROVISIONAL_DAILY_XP_CAP - dailyUsed));
          if (rule.perGoalCapped) amount = Math.min(amount, Math.max(0, PROVISIONAL_PER_GOAL_DAILY_XP_CAP - goalUsed(c.goalId)));
          if (amount < c.amount) capped = true;
          // A capped award is still recorded (amount possibly 0) so the source is consumed: no re-award later.
          await tx.xpLedgerEntry.create({
            data: { userId, amount, reason: c.source, sourceType: c.sourceType, sourceId: c.sourceId, dedupeKey: c.dedupeKey, dayKey: today },
          });
          newlyAwarded.add(c.dedupeKey);
          if (rule.dailyCapped) dailyUsed += amount;
          if (rule.perGoalCapped) perGoalUsed.set(c.goalId, goalUsed(c.goalId) + amount);
          gained += amount;
        }
      }

      if (revertEntryId) {
        const key = DedupeKeys.revert(revertEntryId);
        const already = await tx.xpLedgerEntry.findUnique({ where: { dedupeKey: key }, select: { id: true } });
        if (!already) {
          const originals = await tx.xpLedgerEntry.findMany({
            where: { userId, sourceType: 'PROGRESS_ENTRY', sourceId: revertEntryId, amount: { gt: 0 } },
            select: { amount: true },
          });
          const sum = originals.reduce((a, e) => a + e.amount, 0);
          if (sum > 0) {
            const amount = -Math.min(sum, oldXp + gained);
            await tx.xpLedgerEntry.create({
              data: { userId, amount, reason: 'REVERT', sourceType: 'PROGRESS_ENTRY', sourceId: revertEntryId, dedupeKey: key, dayKey: today },
            });
            gained += amount;
          }
        }
      }

      const xp = Math.max(0, oldXp + gained);
      const computed = levelForXp(xp);
      const newLevel = PROVISIONAL_LEVEL_NEVER_DECREASES ? Math.max(oldLevel, computed) : computed;
      if (gained !== 0 || newLevel !== oldLevel) {
        await tx.userStats.update({ where: { userId }, data: { xp, level: newLevel } });
      }
      return { xpGained: gained, xpCapped: capped, oldLevel, newLevel, xp, legendaryPraiseAt: stats?.legendaryPraiseAt ?? null };
    };

    try {
      const res = await this.prisma.$transaction((tx) => run(tx as unknown as PrismaTx));
      return { ...res, newlyAwarded };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // concurrent duplicate award won the race → nothing awarded by this call
      const stats = await this.prisma.userStats.findUnique({ where: { userId } });
      const lvl = stats?.level ?? 1;
      return { xpGained: 0, xpCapped: false, oldLevel: lvl, newLevel: lvl, xp: stats?.xp ?? 0, legendaryPraiseAt: stats?.legendaryPraiseAt ?? null, newlyAwarded: new Set() };
    }
  }

  /**
   * Legendary praise (spec §14) – once per ACCOUNT. Conditional update `where legendaryPraiseAt IS NULL`
   * guarantees it can never be granted twice (changing personality later does not re-grant).
   * The text comes from the server-only file and is copied into UserStats at unlock time.
   */
  async unlockLegendary(userId: string, personality: Personality, now = new Date()): Promise<LegendaryPraiseDto | null> {
    const message = LEGENDARY_PRAISE_TEXTS[personality];
    const res = await this.prisma.userStats.updateMany({
      where: { userId, legendaryPraiseAt: null },
      data: { legendaryPraiseAt: now, legendaryPraisePersonality: personality, legendaryPraiseMessage: message },
    });
    if (res.count !== 1) return null;
    return { unlockedAt: now.toISOString(), personality, message };
  }

  /**
   * Admin panel: grant (or re-send) the legendary praise regardless of level, in the user's current
   * personality. The app shows it once (pending flag → GET /gamification/legendary/pending, then ack).
   */
  async grantLegendaryByAdmin(userId: string, now = new Date()): Promise<LegendaryPraiseDto> {
    const settings = await this.prisma.userSettings.findUnique({ where: { userId }, select: { personality: true } });
    const personality = (settings?.personality as Personality | undefined) ?? 'TRAINER';
    const message = LEGENDARY_PRAISE_TEXTS[personality];
    await this.prisma.userStats.upsert({
      where: { userId },
      create: { userId, legendaryPraiseAt: now, legendaryPraisePersonality: personality, legendaryPraiseMessage: message, legendaryPraisePending: true },
      update: { legendaryPraiseAt: now, legendaryPraisePersonality: personality, legendaryPraiseMessage: message, legendaryPraisePending: true },
    });
    await this.achievements.unlockAll(userId, ['LEGENDARY_PRAISE']);
    return { unlockedAt: now.toISOString(), personality, message };
  }

  /** Praise waiting to be shown in the app (sent by an admin), or null. */
  async getPendingLegendary(userId: string): Promise<LegendaryPraiseDto | null> {
    const s = await this.prisma.userStats.findUnique({ where: { userId }, select: { legendaryPraisePending: true } });
    return s?.legendaryPraisePending ? this.getLegendary(userId) : null;
  }

  async ackPendingLegendary(userId: string): Promise<void> {
    await this.prisma.userStats.updateMany({ where: { userId, legendaryPraisePending: true }, data: { legendaryPraisePending: false } });
  }

  /** Returns the granted praise or null while locked (controller → 404; text never leaks). */
  async getLegendary(userId: string): Promise<LegendaryPraiseDto | null> {
    const s = await this.prisma.userStats.findUnique({
      where: { userId },
      select: { legendaryPraiseAt: true, legendaryPraisePersonality: true, legendaryPraiseMessage: true },
    });
    if (!s?.legendaryPraiseAt || !s.legendaryPraisePersonality || !s.legendaryPraiseMessage) return null;
    return { unlockedAt: s.legendaryPraiseAt.toISOString(), personality: s.legendaryPraisePersonality as Personality, message: s.legendaryPraiseMessage };
  }

  async getProfileStats(userId: string): Promise<ProfileStats> {
    const [stats, global] = await Promise.all([
      this.prisma.userStats.findUnique({ where: { userId } }),
      this.streaks.getStreak(userId, null),
    ]);
    const xp = stats?.xp ?? 0;
    const level = stats?.level ?? levelForXp(xp);
    const { xpIntoLevel, xpForNextLevel } = levelProgress(xp, level);
    return {
      xp,
      level,
      xpIntoLevel,
      xpForNextLevel,
      rank: this.rankForLevel(level),
      globalStreak: global.current,
      longestGlobalStreak: global.longest,
      legendaryPraiseUnlocked: !!stats?.legendaryPraiseAt,
    };
  }

  async getGoalStreak(userId: string, goalId: string): Promise<{ current: number; longest: number }> {
    const s = await this.streaks.getStreak(userId, goalId);
    return { current: s.current, longest: s.longest };
  }

  /** Records anomaly (never punishes automatically – spec §19.4). */
  async flagAnomaly(userId: string, type: string, details: Record<string, unknown>): Promise<void> {
    await this.antiCheat.flag(userId, type, details);
  }

  rankForLevel(level: number): string {
    return rankForLevelFn(level);
  }

  /** used by tests / reports */
  async isLegendaryUnlocked(userId: string): Promise<{ unlocked: boolean; personality: Personality | null }> {
    const s = await this.prisma.userStats.findUnique({ where: { userId }, select: { legendaryPraiseAt: true, legendaryPraisePersonality: true } });
    return { unlocked: !!s?.legendaryPraiseAt, personality: s?.legendaryPraiseAt ? ((s.legendaryPraisePersonality as Personality | null) ?? null) : null };
  }

  async getXpHistory(userId: string, limit: number): Promise<{ amount: number; reason: string; createdAt: string }[]> {
    const rows = await this.prisma.xpLedgerEntry.findMany({
      where: { userId, amount: { not: 0 } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: { amount: true, reason: true, createdAt: true },
    });
    return rows.map((r) => ({ amount: r.amount, reason: r.reason, createdAt: r.createdAt.toISOString() }));
  }
}

/** Minimal interactive-transaction client surface used here (keeps mocks simple). */
type PrismaTx = Pick<PrismaService, 'userStats' | 'xpLedgerEntry' | '$queryRaw'>;

export function streakBonus(streakLength: number): number {
  const steps = Math.min(Math.max(streakLength - 1, 0), PROVISIONAL_STREAK_BONUS.maxSteps);
  return steps * PROVISIONAL_STREAK_BONUS.perPeriod;
}

export function isLongTerm(createdAt: Date, now: Date): boolean {
  return now.getTime() - createdAt.getTime() >= PROVISIONAL_LONG_TERM_GOAL_MIN_DAYS * 86_400_000;
}
