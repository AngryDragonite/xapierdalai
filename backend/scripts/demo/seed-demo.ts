/**
 * Demo data for prompt tuning ("dopracowanie promptów", docs/ROADMAP.md – Etap 1).
 *
 * Creates fictional users with goals, progress, screen time, streaks, friendships and groups, so AI
 * notifications / comments / taunts / weekly reports can be generated on realistic data
 * (see scripts/demo/ai-samples.ts).
 *
 * SAFETY: touches ONLY users whose e-mail ends with DEMO_DOMAIN and the groups they own – real accounts
 * are never read or modified. Every run first deletes the previous demo data, so it can be re-run.
 *
 * Usage (from backend/):
 *   npm run demo:seed              – (re)create demo data
 *   npm run demo:seed -- --delete  – only delete demo data
 *
 * The demo accounts can log in to the app (e-mail + DEMO_PASSWORD) to look at the data on a phone.
 */
import 'dotenv/config';
import { randomBytes } from 'crypto';
import { PrismaClient, Prisma, type Checkpoint } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { addDays, dayKeyToDate, localParts, localToUtc } from '../../src/notifications/local-time';
import { periodBounds } from '../../src/common/time';
import { levelForXp } from '../../src/gamification/levels';
import type { Gender, GoalType, Period, Personality, ScreenTimeVisibility, Visibility } from '../../src/shared';

export const DEMO_DOMAIN = '@demo.xapierdalai.test';
export const DEMO_PASSWORD = 'DemoDemo123';
const TZ = 'Europe/Warsaw';
const DEVICE = 'demo-device';
const HISTORY_DAYS = 24; // covers the current week, the last full week (report) and the one before (comparison)

// ───────────────────────── personas

interface AppSpec {
  pkg: string;
  label: string;
  minutes: number; // typical daily usage
  limit?: number; // user-set daily limit
  distraction?: boolean; // default true
  night?: number; // share of usage between 22:00 and 06:00 (0..1)
}

interface CheckpointSpec {
  title: string;
  doneDaysAgo: number | null;
}

interface GoalSpec {
  title: string;
  type: GoalType;
  visibility?: Visibility;
  createdDaysAgo: number;
  period?: Period;
  timesPerPeriod?: number;
  target?: number;
  unit?: string;
  deadlineInDays?: number;
  /** deadline moved later on that day (counts as "postponed" in reports) – deadlineInDays is the NEW deadline */
  postponed?: { daysAgo: number; oldDeadlineInDays: number };
  limitedPackages?: string[];
  checkpoints?: CheckpointSpec[];
  /** value logged on a day (daysAgo → value); RECURRING: any value > 0 = one completion */
  daily?: (daysAgo: number, rnd: () => number) => number;
  streak?: { current: number; longest: number };
}

interface Persona {
  username: string;
  gender: Gender;
  age: number;
  personality: Personality;
  roastLevel: number;
  screenTimeVisibility: ScreenTimeVisibility;
  baseXp: number; // XP earned before the seeded history
  streak: { current: number; longest: number };
  apps: AppSpec[];
  goals: GoalSpec[];
}

const IG = 'com.instagram.android';
const FB = 'com.facebook.katana';
const TT = 'com.zhiliaoapp.musically';
const YT = 'com.google.android.youtube';
const RD = 'com.reddit.frontpage';
const SC = 'com.snapchat.android';
const X = 'com.twitter.android';
const LI = 'com.linkedin.android';
const SP = 'com.spotify.music';

const PERSONAS: Persona[] = [
  {
    username: 'kuba_leniwiec',
    gender: 'MALE',
    age: 24,
    personality: 'TRAINER',
    roastLevel: 4,
    screenTimeVisibility: 'PER_APP',
    baseXp: 700,
    streak: { current: 0, longest: 12 },
    apps: [
      { pkg: IG, label: 'Instagram', minutes: 135, limit: 60 },
      { pkg: TT, label: 'TikTok', minutes: 85 },
      { pkg: YT, label: 'YouTube', minutes: 50 },
      { pkg: SP, label: 'Spotify', minutes: 90, distraction: false },
    ],
    goals: [
      {
        title: 'Siłownia 3x w tygodniu',
        type: 'RECURRING',
        period: 'WEEK',
        timesPerPeriod: 3,
        createdDaysAgo: 23,
        daily: (d) => ([22, 20, 18, 15, 13, 8].includes(d) ? 1 : 0),
        streak: { current: 0, longest: 2 },
      },
      {
        title: 'Przeczytać „Diunę”',
        type: 'QUANTITATIVE',
        target: 600,
        unit: 'stron',
        createdDaysAgo: 20,
        deadlineInDays: 12,
        daily: (d) => ({ 19: 40, 17: 25, 14: 30, 7: 25 })[d] ?? 0,
      },
      {
        title: 'Instagram max 60 min dziennie',
        type: 'SCREEN_TIME_LIMIT',
        period: 'DAY',
        target: 60,
        limitedPackages: [IG],
        createdDaysAgo: 21,
      },
    ],
  },
  {
    username: 'ola.ambitna',
    gender: 'FEMALE',
    age: 29,
    personality: 'GENERAL',
    roastLevel: 3,
    screenTimeVisibility: 'TOTALS_ONLY',
    baseXp: 2300,
    streak: { current: 18, longest: 18 },
    apps: [
      { pkg: YT, label: 'YouTube', minutes: 40 },
      { pkg: IG, label: 'Instagram', minutes: 25, limit: 30 },
    ],
    goals: [
      {
        title: 'Hiszpański 30 min dziennie',
        type: 'TIME_BASED',
        period: 'DAY',
        target: 30,
        createdDaysAgo: 23,
        daily: (d, rnd) => ([17, 11].includes(d) ? 0 : d === 0 ? 20 : 30 + Math.floor(rnd() * 16)),
        streak: { current: 10, longest: 10 },
      },
      {
        title: 'Bieganie 20 km tygodniowo',
        type: 'QUANTITATIVE',
        period: 'WEEK',
        target: 20,
        unit: 'km',
        createdDaysAgo: 22,
        daily: (d, rnd) => (d % 3 === 1 ? 5 + Math.round(rnd() * 3) : 0),
        streak: { current: 2, longest: 2 },
      },
      {
        title: 'Przeprowadzka do nowego mieszkania',
        type: 'ONE_TIME',
        createdDaysAgo: 16,
        deadlineInDays: 4,
        checkpoints: [
          { title: 'Spakować książki', doneDaysAgo: 10 },
          { title: 'Zamówić firmę przeprowadzkową', doneDaysAgo: 6 },
          { title: 'Przepisać prąd i internet', doneDaysAgo: 2 },
          { title: 'Spakować kuchnię', doneDaysAgo: null },
          { title: 'Oddać klucze', doneDaysAgo: null },
        ],
      },
    ],
  },
  {
    username: 'marek_nocny',
    gender: 'MALE',
    age: 34,
    personality: 'GRANDMA',
    roastLevel: 2,
    screenTimeVisibility: 'PER_APP',
    baseXp: 350,
    streak: { current: 2, longest: 6 },
    apps: [
      { pkg: RD, label: 'Reddit', minutes: 110, night: 0.5 },
      { pkg: YT, label: 'YouTube', minutes: 95, limit: 60, night: 0.4 },
    ],
    goals: [
      {
        title: 'Spać przed 23:30',
        type: 'RECURRING',
        period: 'DAY',
        timesPerPeriod: 1,
        createdDaysAgo: 22,
        daily: (d, rnd) => (d > 0 && rnd() < 0.3 ? 1 : 0),
      },
      {
        title: 'Pić 2 litry wody',
        type: 'QUANTITATIVE',
        period: 'DAY',
        target: 2000,
        unit: 'ml',
        createdDaysAgo: 20,
        daily: (d, rnd) => (d === 0 ? 500 : rnd() < 0.2 ? 2000 : 1000 + Math.round(rnd() * 3) * 250),
      },
    ],
  },
  {
    username: 'zuza16',
    gender: 'FEMALE',
    age: 16,
    personality: 'TRAINER',
    roastLevel: 2, // minors: max MINOR_MAX_ROAST_LEVEL
    screenTimeVisibility: 'TOTALS_ONLY',
    baseXp: 550,
    streak: { current: 5, longest: 9 },
    apps: [
      { pkg: TT, label: 'TikTok', minutes: 190, limit: 90, night: 0.25 },
      { pkg: IG, label: 'Instagram', minutes: 60 },
      { pkg: SC, label: 'Snapchat', minutes: 45 },
    ],
    goals: [
      {
        title: 'Próbna matura z matmy',
        type: 'ONE_TIME',
        createdDaysAgo: 19,
        deadlineInDays: 9,
        checkpoints: [
          { title: 'Funkcje kwadratowe', doneDaysAgo: 12 },
          { title: 'Ciągi', doneDaysAgo: 5 },
          { title: 'Trygonometria', doneDaysAgo: null },
          { title: 'Geometria analityczna', doneDaysAgo: null },
          { title: 'Arkusz próbny na czas', doneDaysAgo: null },
        ],
      },
      {
        title: 'Lekcje 60 min dziennie',
        type: 'TIME_BASED',
        period: 'DAY',
        target: 60,
        createdDaysAgo: 19,
        daily: (d, rnd) => (d === 0 ? 0 : 25 + Math.floor(rnd() * 45)),
        streak: { current: 1, longest: 4 },
      },
    ],
  },
  {
    username: 'piotr_ceo',
    gender: 'MALE',
    age: 41,
    personality: 'GENERAL',
    roastLevel: 5,
    screenTimeVisibility: 'PER_APP',
    baseXp: 3500,
    streak: { current: 7, longest: 21 },
    apps: [
      { pkg: FB, label: 'Facebook', minutes: 55, limit: 20 },
      { pkg: LI, label: 'LinkedIn', minutes: 35 },
      { pkg: X, label: 'X', minutes: 40, night: 0.2 },
    ],
    goals: [
      {
        title: 'Napisać biznesplan',
        type: 'ONE_TIME',
        createdDaysAgo: 23,
        deadlineInDays: -2,
        postponed: { daysAgo: 6, oldDeadlineInDays: -6 },
        checkpoints: [
          { title: 'Analiza rynku', doneDaysAgo: 15 },
          { title: 'Model finansowy', doneDaysAgo: null },
          { title: 'Strategia marketingowa', doneDaysAgo: null },
          { title: 'Prezentacja dla inwestora', doneDaysAgo: null },
        ],
      },
      {
        title: 'Rower 100 km tygodniowo',
        type: 'QUANTITATIVE',
        period: 'WEEK',
        target: 100,
        unit: 'km',
        createdDaysAgo: 23,
        daily: (d, rnd) => (d % 7 === 2 || d % 7 === 3 ? 25 + Math.round(rnd() * 20) : 0),
      },
      {
        title: 'Facebook max 20 min w pracy',
        type: 'SCREEN_TIME_LIMIT',
        period: 'DAY',
        target: 20,
        limitedPackages: [FB],
        createdDaysAgo: 14,
      },
    ],
  },
  {
    username: 'ania_zen',
    gender: 'FEMALE',
    age: 22,
    personality: 'GRANDMA',
    roastLevel: 1,
    screenTimeVisibility: 'TOTALS_ONLY',
    baseXp: 1600,
    streak: { current: 25, longest: 25 },
    apps: [
      { pkg: IG, label: 'Instagram', minutes: 20, limit: 30 },
      { pkg: YT, label: 'YouTube', minutes: 15 },
    ],
    goals: [
      {
        title: 'Medytacja 10 min',
        type: 'TIME_BASED',
        period: 'DAY',
        target: 10,
        createdDaysAgo: 24,
        daily: (_d, rnd) => 10 + Math.floor(rnd() * 6),
        streak: { current: 24, longest: 24 },
      },
      {
        title: 'Joga 3x w tygodniu',
        type: 'RECURRING',
        period: 'WEEK',
        timesPerPeriod: 3,
        createdDaysAgo: 24,
        daily: (d) => ([0, 2, 4].includes((d + 7) % 7) ? 1 : 0),
        streak: { current: 3, longest: 3 },
      },
    ],
  },
];

const GROUPS: { name: string; owner: string; members: string[] }[] = [
  { name: 'Ekipa z siłowni', owner: 'kuba_leniwiec', members: ['kuba_leniwiec', 'ola.ambitna', 'piotr_ceo'] },
  { name: 'Rodzinka', owner: 'ania_zen', members: ['ania_zen', 'marek_nocny', 'zuza16'] },
  { name: 'Zarząd', owner: 'piotr_ceo', members: ['piotr_ceo', 'kuba_leniwiec'] },
];

const FRIENDS: [string, string][] = [
  ['kuba_leniwiec', 'ola.ambitna'],
  ['kuba_leniwiec', 'piotr_ceo'],
  ['kuba_leniwiec', 'marek_nocny'],
  ['ania_zen', 'zuza16'],
  ['ania_zen', 'marek_nocny'],
  ['ola.ambitna', 'ania_zen'],
];

// ───────────────────────── helpers

/** Deterministic PRNG (mulberry32) – the same persona gets the same history on every run. */
function prng(seedText: string): () => number {
  let a = [...seedText].reduce((h, c) => (Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0) || 1, 7);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const emailOf = (username: string) => `${username.replace(/[^a-z0-9]/gi, '')}${DEMO_DOMAIN}`;
const inviteCode = () => randomBytes(8).toString('hex').slice(0, 8).toUpperCase();
const daysToMs = (d: number) => d * 86_400_000;

export async function deleteDemoData(prisma: PrismaClient): Promise<number> {
  const users = await prisma.user.findMany({ where: { email: { endsWith: DEMO_DOMAIN } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  if (!ids.length) return 0;
  const groups = await prisma.group.findMany({ where: { ownerId: { in: ids } }, select: { id: true } });
  const groupIds = groups.map((g) => g.id);
  await prisma.$transaction([
    prisma.rankingSnapshot.deleteMany({ where: { groupId: { in: groupIds } } }),
    prisma.weeklyTitle.deleteMany({ where: { OR: [{ userId: { in: ids } }, { groupId: { in: groupIds } }] } }),
    prisma.taunt.deleteMany({ where: { OR: [{ fromId: { in: ids } }, { toId: { in: ids } }] } }),
    prisma.reaction.deleteMany({ where: { userId: { in: ids } } }),
    prisma.activityEvent.deleteMany({ where: { actorId: { in: ids } } }),
    prisma.groupMember.deleteMany({ where: { OR: [{ userId: { in: ids } }, { groupId: { in: groupIds } }] } }),
    prisma.group.deleteMany({ where: { id: { in: groupIds } } }), // cascades weekly reports
    prisma.friendship.deleteMany({ where: { OR: [{ requesterId: { in: ids } }, { addresseeId: { in: ids } }] } }),
    prisma.block.deleteMany({ where: { OR: [{ blockerId: { in: ids } }, { blockedId: { in: ids } }] } }),
    prisma.user.deleteMany({ where: { id: { in: ids } } }), // cascades the user's own tables
  ]);
  return ids.length;
}

// ───────────────────────── seeding

interface Ctx {
  prisma: PrismaClient;
  now: Date;
  todayKey: string;
  nowMinute: number;
}

/** Instant on `daysAgo` at a local minute, never in the future. */
function at(ctx: Ctx, daysAgo: number, minute: number): Date | null {
  if (daysAgo === 0) {
    if (ctx.nowMinute < 30) return null;
    minute = Math.min(minute, ctx.nowMinute - 10);
  }
  return localToUtc(addDays(ctx.todayKey, -daysAgo), minute, TZ);
}

async function seedScreenTime(ctx: Ctx, userId: string, p: Persona, rnd: () => number) {
  const daily: Prisma.ScreenTimeDailyCreateManyInput[] = [];
  const syncs: Prisma.ScreenTimeSyncCreateManyInput[] = [];
  const usedByDay = new Map<string, Map<string, number>>(); // dayKey → pkg → minutes
  const dayFraction = Math.min(1, ctx.nowMinute / (22 * 60));
  for (let d = HISTORY_DAYS; d >= 0; d--) {
    const key = addDays(ctx.todayKey, -d);
    const weekday = new Date(`${key}T12:00:00Z`).getUTCDay();
    const weekend = weekday === 0 || weekday === 6 ? 1.3 : 1;
    const used = new Map<string, number>();
    for (const a of p.apps) {
      const minutes = Math.round(a.minutes * (0.7 + rnd() * 0.6) * weekend * (d === 0 ? dayFraction : 1));
      used.set(a.pkg, minutes);
      const nightMinutes = Math.round(minutes * (a.night ?? 0.08));
      const dayMinutes = minutes - nightMinutes;
      // hourly split: night hours 22–05, day hours 08–21 (weighted towards the evening)
      const hourly = new Array<number>(24).fill(0);
      const nightHours = [22, 23, 0, 1, 2, 3];
      const dayHours = [8, 10, 12, 13, 15, 17, 18, 19, 20, 21];
      nightHours.forEach((h) => (hourly[h] += (nightMinutes * 60_000) / nightHours.length));
      dayHours.forEach((h, i) => (hourly[h] += (dayMinutes * 60_000 * (i + 1)) / ((dayHours.length * (dayHours.length + 1)) / 2)));
      daily.push({
        userId,
        deviceId: DEVICE,
        date: dayKeyToDate(key),
        packageName: a.pkg,
        foregroundMs: minutes * 60_000,
        launches: Math.max(1, Math.round(minutes / 4)),
        longestSessionMs: Math.round(minutes * 0.35 * 60_000),
        nightMs: nightMinutes * 60_000,
        hourlyMs: hourly.map(Math.round),
      });
    }
    usedByDay.set(key, used);
    syncs.push({
      userId,
      deviceId: DEVICE,
      date: dayKeyToDate(key),
      permissionGranted: true,
      complete: d > 0,
      lastSyncAt: d === 0 ? ctx.now : localToUtc(addDays(key, 1), 30, TZ),
    });
  }
  await ctx.prisma.screenTimeDaily.createMany({ data: daily });
  await ctx.prisma.screenTimeSync.createMany({ data: syncs });
  await ctx.prisma.monitoredApp.createMany({
    data: p.apps.map((a) => ({
      userId,
      packageName: a.pkg,
      label: a.label,
      countsAsDistraction: a.distraction ?? true,
      dailyLimitMinutes: a.limit ?? null,
    })),
  });
  return usedByDay;
}

async function seedGoal(ctx: Ctx, userId: string, g: GoalSpec, rnd: () => number, usedByDay: Map<string, Map<string, number>>, xp: Prisma.XpLedgerEntryCreateManyInput[]) {
  const { prisma } = ctx;
  const createdAt = at(ctx, g.createdDaysAgo, 9 * 60)!;
  const deadlineAt = (days: number) => localToUtc(addDays(ctx.todayKey, days), 23 * 60 + 59, TZ);
  const isCyclic = g.type !== 'ONE_TIME' && !(g.type === 'QUANTITATIVE' && !g.period);
  const unit = g.type === 'TIME_BASED' || g.type === 'SCREEN_TIME_LIMIT' ? 'minutes' : (g.unit ?? null);
  const checkpointsDone = g.checkpoints?.every((c) => c.doneDaysAgo !== null) ?? false;

  const goal = await prisma.goal.create({
    data: {
      userId,
      title: g.title,
      type: g.type,
      visibility: g.visibility ?? 'PERCENT_ONLY',
      targetValue: g.type === 'RECURRING' || g.type === 'ONE_TIME' ? null : (g.target ?? null),
      unit,
      deadline: g.deadlineInDays !== undefined ? deadlineAt(g.deadlineInDays) : null,
      recurrencePeriod: isCyclic ? (g.period ?? 'DAY') : null,
      timesPerPeriod: g.type === 'RECURRING' ? (g.timesPerPeriod ?? 1) : isCyclic ? 1 : null,
      limitedPackages: g.limitedPackages ?? [],
      version: g.postponed ? 2 : 1,
      createdAt,
    },
  });

  const cps: Checkpoint[] = [];
  for (const [i, c] of (g.checkpoints ?? []).entries()) {
    const doneAt = c.doneDaysAgo === null ? null : at(ctx, c.doneDaysAgo, 19 * 60 + i * 7);
    cps.push(
      await prisma.checkpoint.create({
        data: { goalId: goal.id, title: c.title, order: i, completedAt: doneAt, xpGranted: !!doneAt },
      }),
    );
  }

  const snapshot = (deadline: Date | null) => ({
    title: goal.title,
    description: null,
    type: goal.type,
    status: 'ACTIVE',
    visibility: goal.visibility,
    targetValue: goal.targetValue,
    unit: goal.unit,
    deadline: deadline ? deadline.toISOString() : null,
    recurrencePeriod: goal.recurrencePeriod,
    timesPerPeriod: goal.timesPerPeriod,
    restWeekdays: [],
    limitedPackages: goal.limitedPackages,
    checkpoints: cps.map((c) => ({ id: c.id, title: c.title, order: c.order })),
  });
  if (g.postponed) {
    await prisma.goalVersion.create({ data: { goalId: goal.id, version: 1, snapshot: snapshot(deadlineAt(g.postponed.oldDeadlineInDays)), validFrom: createdAt } });
    await prisma.goalVersion.create({ data: { goalId: goal.id, version: 2, snapshot: snapshot(goal.deadline), validFrom: at(ctx, g.postponed.daysAgo, 21 * 60)! } });
  } else {
    await prisma.goalVersion.create({ data: { goalId: goal.id, version: 1, snapshot: snapshot(goal.deadline), validFrom: createdAt } });
  }

  let op = 0;
  const entry = async (kind: Prisma.ProgressEntryCreateInput['kind'], when: Date, extra: { value?: number; cycleId?: string; checkpointId?: string }, xpAmount: number) => {
    const e = await prisma.progressEntry.create({
      data: { userId, goalId: goal.id, kind, occurredAt: when, clientTimestamp: when, clientOpId: `demo-${goal.id}-${op++}`, ...extra },
    });
    xp.push({
      userId,
      amount: xpAmount,
      reason: kind,
      sourceType: 'PROGRESS',
      sourceId: e.id,
      dedupeKey: `demo:${e.id}`,
      dayKey: localParts(when, TZ).dayKey,
      createdAt: when,
    });
  };

  for (const cp of cps) if (cp.completedAt) await entry('CHECKPOINT_DONE', cp.completedAt, { checkpointId: cp.id }, 25);
  if (g.type === 'ONE_TIME' && cps.length && checkpointsDone) {
    await prisma.goal.update({ where: { id: goal.id }, data: { status: 'COMPLETED', completedAt: cps[cps.length - 1].completedAt } });
  }

  if (!isCyclic) {
    // non-periodic QUANTITATIVE: plain VALUE_ADDED entries
    for (let d = g.createdDaysAgo; d >= 0 && g.daily; d--) {
      const v = g.daily(d, rnd);
      const when = v > 0 ? at(ctx, d, 20 * 60) : null;
      if (when) await entry('VALUE_ADDED', when, { value: v }, 10);
    }
  } else {
    const period = (g.period ?? 'DAY') as Period;
    const target = g.type === 'RECURRING' ? (g.timesPerPeriod ?? 1) : (g.target ?? 0);
    const cycles = new Map<string, { id: string; achieved: number; end: string }>();
    for (let d = g.createdDaysAgo; d >= 0; d--) {
      const key = addDays(ctx.todayKey, -d);
      const { start, end } = periodBounds(period, key);
      let cycle = cycles.get(start);
      if (!cycle) {
        const row = await prisma.goalCycle.create({
          data: {
            goalId: goal.id,
            periodStart: dayKeyToDate(start),
            periodEnd: dayKeyToDate(end),
            target,
            dataComplete: g.type !== 'SCREEN_TIME_LIMIT' || end < ctx.todayKey,
          },
        });
        cycle = { id: row.id, achieved: 0, end };
        cycles.set(start, cycle);
      }
      if (g.type === 'SCREEN_TIME_LIMIT') {
        const used = usedByDay.get(key);
        cycle.achieved += (g.limitedPackages ?? []).reduce((s, pkg) => s + (used?.get(pkg) ?? 0), 0);
        continue;
      }
      const v = g.daily ? g.daily(d, rnd) : 0;
      const when = v > 0 ? at(ctx, d, 18 * 60 + Math.floor(rnd() * 180)) : null;
      if (!when) continue;
      if (g.type === 'RECURRING') {
        if (cycle.achieved >= target) continue;
        await entry('GOAL_COMPLETED', when, { value: 1, cycleId: cycle.id }, 15);
        cycle.achieved += 1;
      } else {
        await entry('VALUE_ADDED', when, { value: v, cycleId: cycle.id }, 10);
        cycle.achieved += v;
      }
    }
    for (const c of cycles.values()) {
      const finished = c.end < ctx.todayKey;
      const completed = g.type === 'SCREEN_TIME_LIMIT' ? finished && c.achieved <= target : c.achieved >= target;
      await prisma.goalCycle.update({ where: { id: c.id }, data: { achieved: c.achieved, completed } });
    }
  }

  if (g.streak) {
    await prisma.streak.create({
      data: { userId, goalId: goal.id, current: g.streak.current, longest: g.streak.longest, lastPeriodKey: addDays(ctx.todayKey, -1) },
    });
  }
}

async function seedPersona(ctx: Ctx, p: Persona, passwordHash: string): Promise<string> {
  const { prisma } = ctx;
  const rnd = prng(p.username);
  const createdAt = at(ctx, HISTORY_DAYS + 2, 10 * 60)!;
  const user = await prisma.user.create({
    data: {
      email: emailOf(p.username),
      passwordHash,
      username: p.username,
      declaredAge: p.age,
      gender: p.gender,
      declaredAgeAt: createdAt,
      onboardingCompleted: true,
      createdAt,
      settings: {
        create: {
          personality: p.personality,
          roastLevel: p.roastLevel,
          trackingConsent: true,
          trackingConsentAt: createdAt,
          screenTimeVisibility: p.screenTimeVisibility,
          timezone: TZ,
        },
      },
    },
  });
  const usedByDay = await seedScreenTime(ctx, user.id, p, rnd);
  const xp: Prisma.XpLedgerEntryCreateManyInput[] = [];
  for (const g of p.goals) await seedGoal(ctx, user.id, g, rnd, usedByDay, xp);
  await prisma.xpLedgerEntry.createMany({ data: xp });
  const totalXp = p.baseXp + xp.reduce((s, e) => s + e.amount, 0);
  await prisma.userStats.create({ data: { userId: user.id, xp: totalXp, level: levelForXp(totalXp) } });
  await prisma.streak.create({
    data: {
      userId: user.id,
      goalId: null,
      current: p.streak.current,
      longest: p.streak.longest,
      lastPeriodKey: p.streak.current > 0 ? addDays(ctx.todayKey, -1) : addDays(ctx.todayKey, -3),
    },
  });
  return user.id;
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const removed = await deleteDemoData(prisma);
    console.log(`Removed ${removed} previous demo users.`);
    if (process.argv.includes('--delete')) return;

    const now = new Date();
    const lp = localParts(now, TZ);
    const ctx: Ctx = { prisma, now, todayKey: lp.dayKey, nowMinute: lp.minuteOfDay };
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

    const ids = new Map<string, string>();
    for (const p of PERSONAS) {
      ids.set(p.username, await seedPersona(ctx, p, passwordHash));
      console.log(`  ${p.username.padEnd(14)} ${emailOf(p.username)}`);
    }
    const joinedAt = new Date(now.getTime() - daysToMs(HISTORY_DAYS));
    for (const g of GROUPS) {
      await prisma.group.create({
        data: {
          name: g.name,
          inviteCode: inviteCode(),
          ownerId: ids.get(g.owner)!,
          timezone: TZ,
          createdAt: joinedAt,
          members: { create: g.members.map((m) => ({ userId: ids.get(m)!, role: m === g.owner ? 'OWNER' : 'MEMBER', joinedAt })) },
        },
      });
    }
    await prisma.friendship.createMany({
      data: FRIENDS.map(([a, b]) => ({ requesterId: ids.get(a)!, addresseeId: ids.get(b)!, accepted: true, createdAt: joinedAt, acceptedAt: joinedAt })),
    });
    console.log(`Seeded ${PERSONAS.length} demo users, ${GROUPS.length} groups, ${FRIENDS.length} friendships. Password: see DEMO_PASSWORD in this script.`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
