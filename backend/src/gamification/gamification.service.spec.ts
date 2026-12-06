// ActivityService / NotificationsService are replaced by plain mocks (their real modules pull in the
// ESM-only @nestjs/schedule, which jest's CJS runtime cannot load).
jest.mock('../social/activity.service', () => ({ ActivityService: class ActivityService {} }));
jest.mock('../notifications/notifications.service', () => ({ NotificationsService: class NotificationsService {} }));

import { FakePrisma } from './fake-prisma.mock-spec';
import { GamificationService, type GamificationEvent } from './gamification.service';
import { AchievementsService } from './achievements.service';
import { StreakService } from './streak.service';
import { AntiCheatService } from './anti-cheat.service';
import { GamificationController } from './gamification.controller';
import { LEVEL_THRESHOLDS, levelForXp, levelProgress, rankForLevel } from './levels';
import { PROVISIONAL_DAILY_XP_CAP, PROVISIONAL_PER_GOAL_DAILY_XP_CAP, PROVISIONAL_XP_RULES } from './gamification.config';
import { addDays, dayKey, isoWeekKey, localMidnightUtc } from './time.util';
import { NotFoundException } from '@nestjs/common';

const U = 'user-1';
const TZ = 'Europe/Warsaw';
const NOW = new Date('2026-12-04T12:00:00Z'); // Friday
const CP = PROVISIONAL_XP_RULES.CHECKPOINT.amount;

function setup() {
  const prisma = new FakePrisma();
  const activity = { publish: jest.fn(async () => undefined) };
  const notifications = { onUserEvent: jest.fn(async () => undefined), registerDeviceToken: jest.fn(), sendPush: jest.fn() };
  const achievements = new AchievementsService(prisma as never, activity as never);
  const streaks = new StreakService(prisma as never, activity as never, notifications as never, achievements);
  const antiCheat = new AntiCheatService(prisma as never);
  const svc = new GamificationService(prisma as never, activity as never, notifications as never, achievements, streaks, antiCheat);
  prisma.tables.userSettings.push({ userId: U, timezone: TZ, personality: 'TRAINER' });
  return { prisma, activity, notifications, achievements, streaks, antiCheat, svc };
}

const done = (checkpointId: string, entry: string, goalId = 'g1'): GamificationEvent => ({
  kind: 'CHECKPOINT_DONE',
  userId: U,
  goalId,
  checkpointId,
  progressEntryId: entry,
});
const undone = (checkpointId: string, entry: string, reverts: string, goalId = 'g1'): GamificationEvent => ({
  kind: 'CHECKPOINT_UNDONE',
  userId: U,
  goalId,
  checkpointId,
  progressEntryId: entry,
  revertsEntryId: reverts,
});

const xpOf = (p: FakePrisma) => p.tables.userStats.find((s) => s.userId === U)?.xp ?? 0;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
});
afterEach(() => jest.useRealTimers());

describe('XP ledger idempotency', () => {
  it('replaying the same checkpoint event awards XP only once', async () => {
    const { svc, prisma } = setup();
    const r1 = await svc.onEvent(done('c1', 'e1'));
    const r2 = await svc.onEvent(done('c1', 'e1'));
    expect(r1.xpGained).toBe(CP);
    expect(r2.xpGained).toBe(0);
    expect(xpOf(prisma)).toBe(CP);
    expect(prisma.tables.xpLedgerEntry).toHaveLength(1);
  });

  it('undo/redo of the same checkpoint never yields XP twice', async () => {
    const { svc, prisma } = setup();
    await svc.onEvent(done('c1', 'e1'));
    const u1 = await svc.onEvent(undone('c1', 'e2', 'e1'));
    expect(u1.xpGained).toBe(-CP); // provisional revert
    const redo = await svc.onEvent(done('c1', 'e3'));
    expect(redo.xpGained).toBe(0); // checkpoint already consumed
    const u2 = await svc.onEvent(undone('c1', 'e4', 'e3'));
    expect(u2.xpGained).toBe(0); // e3 earned nothing → nothing to revert
    await svc.onEvent(done('c1', 'e5'));
    expect(xpOf(prisma)).toBe(0);
    expect(prisma.tables.xpLedgerEntry.filter((e) => e.amount > 0)).toHaveLength(1);
    // replay of the undo does not revert twice
    await svc.onEvent(undone('c1', 'e2', 'e1'));
    expect(xpOf(prisma)).toBe(0);
  });

  it('a concurrent duplicate (P2002 inside tx) results in no award', async () => {
    const { svc, prisma } = setup();
    // simulate the race: findUnique misses the row, create then hits the unique index
    prisma.tables.xpLedgerEntry.push({ id: 'x', userId: U, amount: CP, reason: 'CHECKPOINT', dedupeKey: 'checkpoint:c1@goal:g1', dayKey: '2026-12-04', sourceType: 'PROGRESS_ENTRY', sourceId: 'e0' });
    prisma.tables.userStats.push({ userId: U, xp: CP, level: 1, legendaryPraiseAt: null });
    prisma.xpLedgerEntry.findUnique.mockResolvedValueOnce(null);
    const r = await svc.onEvent(done('c1', 'e1'));
    expect(r.xpGained).toBe(0);
    expect(xpOf(prisma)).toBe(CP);
  });

  it('gives no XP for creating or deleting goals', async () => {
    const { svc, prisma } = setup();
    expect((await svc.onEvent({ kind: 'GOAL_CREATED', userId: U, goalId: 'g9' })).xpGained).toBe(0);
    expect((await svc.onEvent({ kind: 'GOAL_DELETED', userId: U, goalId: 'g9' })).xpGained).toBe(0);
    expect(prisma.tables.xpLedgerEntry).toHaveLength(0);
  });

  it('goal completion is awarded once per goal', async () => {
    const { svc, prisma } = setup();
    prisma.tables.goal.push({ id: 'g1', userId: U, createdAt: NOW, visibility: 'FULL' });
    const a = await svc.onEvent({ kind: 'GOAL_COMPLETED', userId: U, goalId: 'g1', progressEntryId: 'e1' });
    const b = await svc.onEvent({ kind: 'GOAL_COMPLETED', userId: U, goalId: 'g1', progressEntryId: 'e2' });
    expect(a.xpGained).toBe(PROVISIONAL_XP_RULES.GOAL_COMPLETED.amount);
    expect(b.xpGained).toBe(0);
    expect(a.achievementsUnlocked).toContain('FIRST_GOAL_COMPLETED');
  });
});

describe('daily caps', () => {
  it('awards partial XP and flags xpCapped when the daily cap is reached', async () => {
    const { svc, prisma } = setup();
    const today = dayKey(NOW, TZ);
    prisma.tables.xpLedgerEntry.push({ id: 'old', userId: U, amount: PROVISIONAL_DAILY_XP_CAP - 3, reason: 'CYCLE_COMPLETED', dedupeKey: 'cycle:x@goal:gx', dayKey: today, sourceType: 'CYCLE', sourceId: 'x' });
    const r = await svc.onEvent(done('c1', 'e1', 'g2'));
    expect(r.xpGained).toBe(3);
    expect(r.xpCapped).toBe(true);
    const r2 = await svc.onEvent(done('c2', 'e2', 'g3'));
    expect(r2.xpGained).toBe(0);
    expect(r2.xpCapped).toBe(true);
  });

  it('XP from yesterday does not count towards today', async () => {
    const { svc, prisma } = setup();
    prisma.tables.xpLedgerEntry.push({ id: 'old', userId: U, amount: PROVISIONAL_DAILY_XP_CAP, reason: 'CHECKPOINT', dedupeKey: 'checkpoint:old@goal:g1', dayKey: addDays(dayKey(NOW, TZ), -1), sourceType: 'PROGRESS_ENTRY', sourceId: 'x' });
    expect((await svc.onEvent(done('c1', 'e1'))).xpGained).toBe(CP);
  });

  it('per-goal cap limits goal splitting into many checkpoints', async () => {
    const { svc } = setup();
    let total = 0;
    let capped = false;
    for (let i = 0; i < PROVISIONAL_PER_GOAL_DAILY_XP_CAP / CP + 3; i++) {
      const r = await svc.onEvent(done(`c${i}`, `e${i}`));
      total += r.xpGained;
      capped = capped || r.xpCapped;
    }
    expect(total).toBe(PROVISIONAL_PER_GOAL_DAILY_XP_CAP);
    expect(capped).toBe(true);
  });
});

describe('levels & ranks', () => {
  it('computes levels from the threshold curve', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(LEVEL_THRESHOLDS[2] - 1)).toBe(1);
    expect(levelForXp(LEVEL_THRESHOLDS[2])).toBe(2);
    expect(levelForXp(LEVEL_THRESHOLDS[3])).toBe(3);
    expect(levelForXp(10_000_000)).toBe(100);
    expect(levelProgress(LEVEL_THRESHOLDS[2] + 7, 2)).toEqual({ xpIntoLevel: 7, xpForNextLevel: LEVEL_THRESHOLDS[3] - LEVEL_THRESHOLDS[2] });
    expect(levelProgress(10_000_000, 100).xpForNextLevel).toBe(0);
    for (let l = 2; l <= 100; l++) expect(LEVEL_THRESHOLDS[l]).toBeGreaterThan(LEVEL_THRESHOLDS[l - 1]);
  });

  it('maps levels to spec example ranks', () => {
    expect(rankForLevel(1)).toBe('Profesjonalny odkładacz');
    expect(rankForLevel(4)).toBe('Profesjonalny odkładacz');
    expect(rankForLevel(5)).toBe('Minister Wymówek');
    expect(rankForLevel(10)).toBe('W końcu coś robisz');
    expect(rankForLevel(20)).toBe('Człowiek czynu');
    expect(rankForLevel(30)).toBe('Maszyna');
    expect(rankForLevel(50)).toBe('Nie do zatrzymania');
    expect(rankForLevel(75)).toBe('Legenda');
    expect(rankForLevel(100)).toBe('Zasłużony szacunek');
  });

  it('level up returns rewards and publishes activity + notification', async () => {
    const { svc, prisma, activity, notifications } = setup();
    prisma.tables.userStats.push({ userId: U, xp: LEVEL_THRESHOLDS[5] - 2, level: 4, legendaryPraiseAt: null });
    const r = await svc.onEvent(done('c1', 'e1'));
    expect(r.leveledUp).toBe(true);
    expect(r.newLevel).toBe(5);
    expect(r.newRank).toBe('Minister Wymówek');
    expect(activity.publish).toHaveBeenCalledWith(U, 'LEVEL_UP', { level: 5, rank: 'Minister Wymówek' });
    expect(notifications.onUserEvent).toHaveBeenCalledWith(U, 'LEVEL_UP', expect.objectContaining({ level: 5 }));
  });

  it('reverting XP does not lower the level (provisional) and does not re-trigger level-up', async () => {
    const { svc, prisma, activity } = setup();
    prisma.tables.userStats.push({ userId: U, xp: LEVEL_THRESHOLDS[2] - 2, level: 1, legendaryPraiseAt: null });
    await svc.onEvent(done('c1', 'e1'));
    await svc.onEvent(undone('c1', 'e2', 'e1'));
    expect(prisma.tables.userStats[0].level).toBe(2);
    await svc.onEvent(done('c2', 'e3'));
    expect(activity.publish.mock.calls.filter((c: unknown[]) => c[1] === 'LEVEL_UP')).toHaveLength(1);
  });

  it('getProfileStats returns defaults for a fresh user', async () => {
    const { svc } = setup();
    expect(await svc.getProfileStats(U)).toEqual({
      xp: 0,
      level: 1,
      xpIntoLevel: 0,
      xpForNextLevel: LEVEL_THRESHOLDS[2],
      rank: 'Profesjonalny odkładacz',
      globalStreak: 0,
      longestGlobalStreak: 0,
      legendaryPraiseUnlocked: false,
    });
  });
});

describe('streaks', () => {
  function weeklyGoal(prisma: FakePrisma) {
    prisma.tables.goal.push({ id: 'gw', userId: U, status: 'ACTIVE', deletedAt: null, recurrencePeriod: 'WEEK', timesPerPeriod: 3, restWeekdays: [], createdAt: new Date('2026-11-01T00:00:00Z') });
    const mk = (id: string, start: string) =>
      prisma.tables.goalCycle.push({ id, goalId: 'gw', periodStart: new Date(`${start}T00:00:00Z`), periodEnd: new Date(`${addDays(start, 6)}T00:00:00Z`), completed: true });
    mk('w47', '2026-11-16');
    mk('w48', '2026-11-23');
  }

  it('3×/week goal: streak counts weeks, no daily activity needed', async () => {
    const { streaks, prisma, activity } = setup();
    weeklyGoal(prisma);
    await streaks.onCycleCompleted(U, 'gw', 'w47');
    const r = await streaks.onCycleCompleted(U, 'gw', 'w48');
    expect(r.current).toBe(2);
    // days without activity inside the next week do not break it
    await streaks.closeDay(U, '2026-12-01', TZ);
    await streaks.closeDay(U, '2026-12-03', TZ);
    expect((await streaks.getStreak(U, 'gw')).current).toBe(2);
    expect(prisma.tables.streak.find((s) => s.goalId === 'gw')?.lastPeriodKey).toBe('2026-W48');
    expect(activity.publish).not.toHaveBeenCalledWith(U, 'STREAK_LOST', expect.anything(), 'gw');
    // a whole missed week (W49 & W50) breaks it
    await streaks.closeDay(U, '2026-12-13', TZ);
    expect((await streaks.getStreak(U, 'gw')).current).toBe(0);
    expect(activity.publish).toHaveBeenCalledWith(U, 'STREAK_LOST', { streak: 2 }, 'gw');
  });

  it('cycle completion via onEvent awards cycle XP + streak bonus, idempotently', async () => {
    const { svc, prisma } = setup();
    weeklyGoal(prisma);
    const a = await svc.onEvent({ kind: 'CYCLE_COMPLETED', userId: U, goalId: 'gw', cycleId: 'w47' });
    const b = await svc.onEvent({ kind: 'CYCLE_COMPLETED', userId: U, goalId: 'gw', cycleId: 'w48' });
    const b2 = await svc.onEvent({ kind: 'CYCLE_COMPLETED', userId: U, goalId: 'gw', cycleId: 'w48' });
    expect(a.xpGained).toBe(PROVISIONAL_XP_RULES.CYCLE_COMPLETED.amount);
    expect(b.xpGained).toBeGreaterThan(PROVISIONAL_XP_RULES.CYCLE_COMPLETED.amount); // + streak bonus
    expect(b2.xpGained).toBe(0);
  });

  function dailyGoal(prisma: FakePrisma, restWeekdays: number[] = []) {
    prisma.tables.goal.push({ id: 'gd', userId: U, status: 'ACTIVE', deletedAt: null, recurrencePeriod: 'DAY', timesPerPeriod: 1, restWeekdays, createdAt: new Date('2026-11-01T00:00:00Z') });
    for (const d of ['2026-12-01', '2026-12-03']) {
      prisma.tables.goalCycle.push({ id: `c-${d}`, goalId: 'gd', periodStart: new Date(`${d}T00:00:00Z`), periodEnd: new Date(`${d}T00:00:00Z`), completed: true });
    }
  }

  it('control: a skipped (non-rest) day breaks a daily streak', async () => {
    const { streaks, prisma } = setup();
    dailyGoal(prisma);
    await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-01');
    expect((await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-03')).current).toBe(1);
  });

  it('a RestDay row does not break a daily streak', async () => {
    const { streaks, prisma, activity } = setup();
    dailyGoal(prisma);
    prisma.tables.restDay.push({ userId: U, date: new Date('2026-12-02T00:00:00Z'), goalId: null });
    await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-01');
    await streaks.closeDay(U, '2026-12-02', TZ); // close the rest day
    expect(activity.publish).not.toHaveBeenCalledWith(U, 'STREAK_LOST', expect.anything(), 'gd');
    expect((await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-03')).current).toBe(2);
  });

  it('goal.restWeekdays do not break a daily streak', async () => {
    const { streaks, prisma } = setup();
    dailyGoal(prisma, [3]); // 2026-12-02 is a Wednesday
    await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-01');
    await streaks.closeDay(U, '2026-12-02', TZ);
    expect((await streaks.getStreak(U, 'gd')).current).toBe(1);
    expect((await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-03')).current).toBe(2);
  });

  it('global streak skips whole-day rest days and breaks on a missed day', async () => {
    const { streaks, prisma, notifications } = setup();
    dailyGoal(prisma);
    prisma.tables.restDay.push({ userId: U, date: new Date('2026-12-02T00:00:00Z'), goalId: null });
    await streaks.registerGlobalDay(U, '2026-12-01', TZ);
    await streaks.closeDay(U, '2026-12-02', TZ);
    await streaks.registerGlobalDay(U, '2026-12-03', TZ);
    expect((await streaks.getStreak(U, null)).current).toBe(2);
    // 12-04: daily goal planned but no completed cycle → MISSED → lost at close
    await streaks.closeDay(U, '2026-12-04', TZ);
    expect((await streaks.getStreak(U, null)).current).toBe(0);
    expect((await streaks.getStreak(U, null)).longest).toBe(2);
    expect(notifications.onUserEvent).toHaveBeenCalledWith(U, 'STREAK_LOST', expect.objectContaining({ streak: 2, scope: 'GLOBAL' }));
  });

  it('evening at-risk check notifies once when today is not done', async () => {
    const { streaks, prisma, notifications } = setup();
    dailyGoal(prisma);
    await streaks.onCycleCompleted(U, 'gd', 'c-2026-12-03');
    const sent = await streaks.checkAtRisk(U, '2026-12-04', TZ);
    expect(sent).toBe(true);
    expect(notifications.onUserEvent).toHaveBeenCalledWith(U, 'STREAK_AT_RISK', expect.objectContaining({ goalId: 'gd' }));
  });
});

describe('legendary praise', () => {
  function nearMax(prisma: FakePrisma) {
    prisma.tables.userStats.push({ userId: U, xp: LEVEL_THRESHOLDS[100] - 2, level: 99, legendaryPraiseAt: null, legendaryPraisePersonality: null, legendaryPraiseMessage: null });
  }

  it('unlocks exactly once and is not re-granted after a personality change', async () => {
    const { svc, prisma } = setup();
    nearMax(prisma);
    expect(await svc.getLegendary(U)).toBeNull();
    const r = await svc.onEvent(done('c1', 'e1'));
    expect(r.newLevel).toBe(100);
    expect(r.legendaryPraise).toEqual(expect.objectContaining({ personality: 'TRAINER' }));
    expect(r.legendaryPraise?.message.length).toBeGreaterThan(10);
    expect(r.achievementsUnlocked).toContain('LEGENDARY_PRAISE');

    prisma.tables.userSettings[0].personality = 'GENERAL';
    const r2 = await svc.onEvent(done('c2', 'e2'));
    expect(r2.legendaryPraise).toBeNull();
    expect(await svc.unlockLegendary(U, 'GENERAL')).toBeNull();
    expect(await svc.isLegendaryUnlocked(U)).toEqual({ unlocked: true, personality: 'TRAINER' });
    expect((await svc.getLegendary(U))?.message).toBe(r.legendaryPraise?.message);
  });

  it('controller returns 404 while locked (text never leaks)', async () => {
    const { svc, achievements, streaks } = setup();
    const ctrl = new GamificationController(svc, achievements, streaks);
    await expect(ctrl.legendary({ userId: U })).rejects.toBeInstanceOf(NotFoundException);
    const list = await ctrl.listAchievements({ userId: U });
    const legendary = list.find((a) => a.code === 'LEGENDARY_PRAISE');
    expect(legendary?.unlockedAt).toBeNull();
    expect(JSON.stringify(list)).not.toContain('Spocznij');
  });
});

describe('anti-cheat (detection only)', () => {
  it('flags mass create/delete without touching XP', async () => {
    const { svc, prisma } = setup();
    for (let i = 0; i < 25; i++) prisma.tables.goal.push({ id: `m${i}`, userId: U, createdAt: NOW, deletedAt: i < 12 ? NOW : null });
    await svc.onEvent({ kind: 'GOAL_DELETED', userId: U, goalId: 'm0' });
    expect(prisma.tables.anomalyFlag.map((a) => a.type)).toContain('MASS_CREATE_DELETE');
    expect(prisma.tables.xpLedgerEntry).toHaveLength(0);
  });

  it('flags impossible values and repeated toggles', async () => {
    const { antiCheat, prisma } = setup();
    const t1 = await antiCheat.inspect({ kind: 'VALUE_ADDED', userId: U, goalId: 'g1', value: -5, progressEntryId: 'e1' }, TZ, NOW);
    expect(t1).toContain('IMPOSSIBLE_VALUE');
    for (let i = 0; i < 6; i++) prisma.tables.progressEntry.push({ id: `p${i}`, userId: U, checkpointId: 'c1', occurredAt: NOW });
    const t2 = await antiCheat.inspect(done('c1', 'p5'), TZ, NOW);
    expect(t2).toContain('REPEATED_TOGGLE');
  });
});

describe('time utils', () => {
  it('computes day keys in the user timezone and ISO weeks', () => {
    expect(dayKey(new Date('2026-12-04T23:30:00Z'), 'Europe/Warsaw')).toBe('2026-12-05');
    expect(dayKey(new Date('2026-12-04T23:30:00Z'), 'America/New_York')).toBe('2026-12-04');
    expect(isoWeekKey('2026-12-04')).toBe('2026-W49');
    expect(isoWeekKey('2027-01-01')).toBe('2026-W53');
    expect(isoWeekKey('2027-01-04')).toBe('2027-W01');
    // DST: local midnight in Warsaw after the October switch is 23:00Z the day before
    expect(localMidnightUtc('2026-10-26', 'Europe/Warsaw').toISOString()).toBe('2026-10-25T23:00:00.000Z');
    expect(localMidnightUtc('2026-07-01', 'Europe/Warsaw').toISOString()).toBe('2026-06-30T22:00:00.000Z');
  });
});
