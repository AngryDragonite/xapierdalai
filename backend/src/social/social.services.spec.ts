/* Service-level tests with mocked Prisma / AiService / NotificationsService / GamificationService. */
import { HttpException } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { TauntsService } from './taunts.service';
import { RankingsService } from './rankings.service';
import { GroupsService } from './groups.service';
import { SocialGraphService } from './social-graph.service';
import { SocialDataService } from './social-data.service';
import { PROVISIONAL_MAX_TAUNTS_PER_PAIR_PER_DAY, PROVISIONAL_MAX_TAUNTS_PER_SENDER_PER_DAY } from './social.config';

type Fn = jest.Mock;
const MODELS = [
  'user',
  'userSettings',
  'friendship',
  'block',
  'group',
  'groupMember',
  'activityEvent',
  'reaction',
  'taunt',
  'goal',
  'screenTimeSync',
  'screenTimeDaily',
  'monitoredApp',
  'xpLedgerEntry',
  'rankingSnapshot',
  'weeklyTitle',
  'contentReport',
];

function mockPrisma() {
  const p: Record<string, Record<string, Fn>> & { $transaction: Fn } = { $transaction: jest.fn(async (ops: unknown[]) => Promise.all(ops)) } as never;
  for (const m of MODELS) {
    p[m] = {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
      findFirst: jest.fn().mockResolvedValue(null),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: `${m}-new`, createdAt: new Date('2026-12-04T10:00:00Z'), readAt: null, ...data })),
      update: jest.fn().mockResolvedValue({}),
      upsert: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      groupBy: jest.fn().mockResolvedValue([]),
    };
  }
  p.user.findMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id, username: `user-${id}`, avatar: null })));
  p.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({ id: where.id, username: `user-${where.id}` }));
  p.user.findFirst.mockImplementation(async ({ where }: { where: { id?: string } }) => (where.id ? { id: where.id } : null));
  return p;
}

function build() {
  const prisma = mockPrisma();
  const gamification = {
    getProfileStats: jest.fn().mockResolvedValue({ xp: 0, level: 3, xpIntoLevel: 0, xpForNextLevel: 100, rank: 'Minister Wymówek', globalStreak: 2, longestGlobalStreak: 5, legendaryPraiseUnlocked: false }),
    rankForLevel: jest.fn().mockReturnValue('Profesjonalny odkładacz'),
    onEvent: jest.fn(),
    flagAnomaly: jest.fn(),
  };
  const ai = { generateTaunt: jest.fn().mockResolvedValue(null) };
  const notifications = { sendPush: jest.fn().mockResolvedValue(undefined) };
  const graph = new SocialGraphService(prisma as never, gamification as never);
  const data = new SocialDataService(prisma as never);
  const taunts = new TauntsService(prisma as never, graph, data, ai as never, notifications as never, gamification as never);
  const activity = new ActivityService(prisma as never, graph, taunts);
  const rankings = new RankingsService(prisma as never, graph, data, gamification as never);
  const groups = new GroupsService(prisma as never, graph, data);
  return { prisma, gamification, ai, notifications, graph, data, taunts, activity, rankings, groups };
}

async function expectHttp(p: Promise<unknown>, status: number, code?: string) {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(HttpException);
    expect((e as HttpException).getStatus()).toBe(status);
    if (code) expect(((e as HttpException).getResponse() as { code: string }).code).toBe(code);
    return;
  }
  throw new Error('expected HttpException');
}

// ───────────────────────────── Taunts

describe('TauntsService', () => {
  it('blocked user cannot taunt (looks like not found)', async () => {
    const t = build();
    t.prisma.block.count.mockResolvedValue(1);
    t.prisma.friendship.count.mockResolvedValue(1);
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' }), 404, 'USER_NOT_FOUND');
    expect(t.prisma.taunt.create).not.toHaveBeenCalled();
    expect(t.notifications.sendPush).not.toHaveBeenCalled();
  });

  it('target with taunts disabled → 403', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.userSettings.findMany.mockResolvedValue([{ userId: 'them', tauntsEnabled: false, screenTimeVisibility: 'TOTALS_ONLY', timezone: 'Europe/Warsaw' }]);
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' }), 403, 'TAUNTS_DISABLED');
  });

  it('strangers (no friendship, no shared group) → 403', async () => {
    const t = build();
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' }), 403, 'NOT_CONNECTED');
  });

  it('target muted the group → 403', async () => {
    const t = build();
    t.prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g', userId: 'me', leftAt: null, muted: false },
      { groupId: 'g', userId: 'them', leftAt: null, muted: true },
    ]);
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE', groupId: 'g' }), 403, 'GROUP_MUTED');
  });

  it('per-pair rate limit → 429 RATE_LIMITED', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.taunt.count.mockImplementation(async ({ where }: { where: { toId?: string } }) => (where.toId ? PROVISIONAL_MAX_TAUNTS_PER_PAIR_PER_DAY : 0));
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' }), 429, 'RATE_LIMITED');
    expect(t.prisma.taunt.create).not.toHaveBeenCalled();
  });

  it('per-sender rate limit → 429', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.taunt.count.mockImplementation(async ({ where }: { where: { toId?: string } }) => (where.toId ? 0 : PROVISIONAL_MAX_TAUNTS_PER_SENDER_PER_DAY));
    await expectHttp(t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' }), 429, 'RATE_LIMITED');
  });

  it('template taunt is stored and pushed', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    const dto = await t.taunts.send('me', { toUserId: 'them', templateKey: 'ALIVE' });
    expect(dto.text).toBe('Halo, żyjesz?');
    expect(t.prisma.taunt.create).toHaveBeenCalledWith({ data: expect.objectContaining({ fromId: 'me', toId: 'them', templateKey: 'ALIVE', aiGenerated: false }) });
    expect(t.notifications.sendPush).toHaveBeenCalledWith('them', expect.any(String), 'Halo, żyjesz?', expect.objectContaining({ type: 'TAUNT' }));
  });

  it('AI taunt: sharedFacts never contain private goal titles; null → template fallback', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.goal.findMany.mockImplementation(async (args: { select?: unknown }) =>
      args.select
        ? [{ title: 'Odwyk od hazardu' }]
        : [
            goalRow('g1', 'Odwyk od hazardu', 'PRIVATE'),
            goalRow('g2', 'Tytuł procentowy', 'PERCENT_ONLY'),
            goalRow('g3', 'Bieganie 5 km', 'FULL'),
          ],
    );
    const dto = await t.taunts.send('me', { toUserId: 'them', ai: true });
    const facts = JSON.stringify(t.ai.generateTaunt.mock.calls[0][2]);
    expect(facts).not.toContain('Odwyk od hazardu');
    expect(facts).not.toContain('Tytuł procentowy');
    expect(facts).toContain('Bieganie 5 km');
    expect(dto.aiGenerated).toBe(false);
    expect(dto.text).toBe('Cel sam się nie zrobi.');
  });

  it('AI output leaking a private goal title is rejected → fallback', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.goal.findMany.mockImplementation(async (args: { select?: unknown }) => (args.select ? [{ title: 'Odwyk od hazardu' }] : [goalRow('g1', 'Odwyk od hazardu', 'PRIVATE')]));
    t.ai.generateTaunt.mockResolvedValue('Jak tam odwyk od hazardu, mistrzu?');
    const dto = await t.taunts.send('me', { toUserId: 'them', ai: true });
    expect(dto.aiGenerated).toBe(false);
    expect(dto.text).not.toContain('hazard');
  });

  it('AI taunt accepted when clean', async () => {
    const t = build();
    t.prisma.friendship.count.mockResolvedValue(1);
    t.ai.generateTaunt.mockResolvedValue('Poziom 3? Mój toster ma więcej ambicji.');
    const dto = await t.taunts.send('me', { toUserId: 'them', ai: true });
    expect(dto.aiGenerated).toBe(true);
  });
});

function goalRow(id: string, title: string, visibility: string) {
  return {
    id,
    userId: 'them',
    title,
    visibility,
    status: 'ACTIVE',
    type: 'ONE_TIME',
    targetValue: null,
    createdAt: new Date('2026-11-01T00:00:00Z'),
    deletedAt: null,
    completedAt: null,
    cycles: [],
    checkpoints: [],
    versions: [],
    progress: [],
  };
}

// ───────────────────────────── Activity

describe('ActivityService', () => {
  it('publish with PRIVATE goal stores no title/percent', async () => {
    const t = build();
    t.prisma.goal.findUnique.mockResolvedValue({ title: 'Odwyk od hazardu', visibility: 'PRIVATE', userId: 'me' });
    await t.activity.publish('me', 'TASK_DONE', { goalTitle: 'Odwyk od hazardu', percent: 100 }, 'g1');
    const data = t.prisma.activityEvent.create.mock.calls[0][0].data;
    expect(data.visibility).toBe('PRIVATE');
    expect(JSON.stringify(data.payload)).not.toContain('hazard');
    expect(data.payload.percent).toBeUndefined();
  });

  it('publish with FULL goal takes the title from the goal', async () => {
    const t = build();
    t.prisma.goal.findUnique.mockResolvedValue({ title: 'Bieganie', visibility: 'FULL', userId: 'me' });
    await t.activity.publish('me', 'TASK_DONE', { percent: 50 }, 'g1');
    expect(t.prisma.activityEvent.create.mock.calls[0][0].data.payload).toEqual({ percent: 50, goalTitle: 'Bieganie' });
  });

  it('publish never throws', async () => {
    const t = build();
    t.prisma.activityEvent.create.mockRejectedValue(new Error('db down'));
    await expect(t.activity.publish('me', 'LEVEL_UP', { level: 2 })).resolves.toBeUndefined();
  });

  it('feed: goal made PRIVATE after publish → title hidden; blocked actors excluded', async () => {
    const t = build();
    t.prisma.block.findMany.mockResolvedValue([{ blockerId: 'me', blockedId: 'enemy' }]);
    t.prisma.friendship.findMany.mockResolvedValue([
      { requesterId: 'me', addresseeId: 'friend', accepted: true },
      { requesterId: 'enemy', addresseeId: 'me', accepted: true },
    ]);
    t.prisma.activityEvent.findMany.mockResolvedValue([
      { id: 'e1', actorId: 'friend', type: 'TASK_DONE', payload: { goalTitle: 'Sekret', percent: 100 }, goalId: 'g1', visibility: 'FULL', createdAt: new Date(), reactions: [] },
    ]);
    t.prisma.goal.findMany.mockResolvedValue([{ id: 'g1', visibility: 'PRIVATE' }]);
    const res = await t.activity.feed('me', {});
    const where = t.prisma.activityEvent.findMany.mock.calls[0][0].where;
    expect(where.actorId.in).toEqual(expect.arrayContaining(['me', 'friend']));
    expect(where.actorId.in).not.toContain('enemy');
    expect(res.items[0].payload).toEqual({});
    expect(JSON.stringify(res)).not.toContain('Sekret');
  });

  it('DONT_BELIEVE reaction: push sent, NO XP / anomaly side effect', async () => {
    const t = build();
    t.prisma.activityEvent.findUnique.mockResolvedValue({ id: 'e1', actorId: 'friend' });
    t.prisma.friendship.count.mockResolvedValue(1);
    const res = await t.activity.toggleReaction('me', 'e1', 'DONT_BELIEVE');
    expect(res.active).toBe(true);
    expect(t.prisma.reaction.create).toHaveBeenCalledWith({ data: { eventId: 'e1', userId: 'me', type: 'DONT_BELIEVE' } });
    expect(t.notifications.sendPush).toHaveBeenCalledWith('friend', expect.any(String), 'Nie wierzę Ci.', expect.anything());
    expect(t.gamification.onEvent).not.toHaveBeenCalled();
    expect(t.gamification.flagAnomaly).not.toHaveBeenCalled();
    expect(t.prisma.xpLedgerEntry.create).not.toHaveBeenCalled();
    expect(t.prisma.rankingSnapshot.upsert).not.toHaveBeenCalled();
  });

  it('DONT_BELIEVE over taunt limit still records the reaction, silently skips push', async () => {
    const t = build();
    t.prisma.activityEvent.findUnique.mockResolvedValue({ id: 'e1', actorId: 'friend' });
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.taunt.count.mockResolvedValue(999);
    await expect(t.activity.toggleReaction('me', 'e1', 'DONT_BELIEVE')).resolves.toEqual({ active: true });
    expect(t.notifications.sendPush).not.toHaveBeenCalled();
  });

  it('reaction on blocked user event → 404', async () => {
    const t = build();
    t.prisma.activityEvent.findUnique.mockResolvedValue({ id: 'e1', actorId: 'enemy' });
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.block.count.mockResolvedValue(1);
    await expectHttp(t.activity.toggleReaction('me', 'e1', 'LOL'), 404);
  });

  it('reaction on own event → 400 (no self-respect / self-LOL)', async () => {
    const t = build();
    t.prisma.activityEvent.findUnique.mockResolvedValue({ id: 'e1', actorId: 'me' });
    for (const type of ['RESPECT', 'LOL', 'DONT_BELIEVE']) {
      await expectHttp(t.activity.toggleReaction('me', 'e1', type), 400);
    }
    expect(t.prisma.reaction.create).not.toHaveBeenCalled();
  });

  it('second toggle removes the reaction', async () => {
    const t = build();
    t.prisma.activityEvent.findUnique.mockResolvedValue({ id: 'e1', actorId: 'friend' });
    t.prisma.friendship.count.mockResolvedValue(1);
    t.prisma.reaction.findUnique.mockResolvedValue({ eventId: 'e1' });
    await expect(t.activity.toggleReaction('me', 'e1', 'LOL')).resolves.toEqual({ active: false });
    expect(t.prisma.reaction.delete).toHaveBeenCalled();
  });
});

// ───────────────────────────── Rankings

describe('RankingsService', () => {
  const now = new Date('2026-12-04T12:00:00Z'); // Friday, week Mon 2026-11-30

  function setupGroup(t: ReturnType<typeof build>) {
    t.prisma.groupMember.findUnique.mockResolvedValue({ groupId: 'g', userId: 'me', leftAt: null });
    t.prisma.group.findUnique.mockResolvedValue({ id: 'g', timezone: 'Europe/Warsaw' });
    t.prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g', userId: 'me', joinedAt: new Date('2026-10-01T00:00:00Z'), leftAt: null },
      { groupId: 'g', userId: 'midweek', joinedAt: new Date('2026-12-02T09:00:00Z'), leftAt: null },
      { groupId: 'g', userId: 'gone', joinedAt: new Date('2026-10-01T00:00:00Z'), leftAt: new Date('2026-11-20T00:00:00Z') },
      { groupId: 'g', userId: 'future', joinedAt: new Date('2026-12-10T00:00:00Z'), leftAt: null },
    ]);
  }

  it('mid-week joiner is included; member who left before the week is not', async () => {
    const t = build();
    setupGroup(t);
    t.prisma.xpLedgerEntry.groupBy.mockResolvedValue([
      { userId: 'me', _sum: { amount: 40 } },
      { userId: 'midweek', _sum: { amount: 70 } },
    ]);
    const r = await t.rankings.get('me', 'g', 'XP', undefined, now);
    expect(r.periodStart).toBe('2026-11-30');
    expect(r.periodEnd).toBe('2026-12-06');
    expect(r.entries.map((e) => [e.user.id, e.position, e.score])).toEqual([
      ['midweek', 1, 70],
      ['me', 2, 40],
    ]);
  });

  it('SCREEN_TIME: user with incomplete data and 0 minutes is never ranked first', async () => {
    const t = build();
    setupGroup(t);
    t.prisma.userSettings.findMany.mockResolvedValue([
      { userId: 'me', trackingConsent: true, screenTimeVisibility: 'TOTALS_ONLY', timezone: 'Europe/Warsaw', tauntsEnabled: true, groupRoastOptIn: true },
      { userId: 'midweek', trackingConsent: true, screenTimeVisibility: 'TOTALS_ONLY', timezone: 'Europe/Warsaw', tauntsEnabled: true, groupRoastOptIn: true },
    ]);
    // me: complete Mon–Thu with 2h IG daily; midweek: only Monday synced, 0 minutes
    const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];
    t.prisma.screenTimeSync.findMany.mockResolvedValue([
      ...days.map((d) => ({ userId: 'me', deviceId: 'd', date: new Date(`${d}T00:00:00Z`), permissionGranted: true, complete: true })),
      { userId: 'midweek', deviceId: 'd', date: new Date('2026-11-30T00:00:00Z'), permissionGranted: true, complete: true },
    ]);
    t.prisma.screenTimeDaily.findMany.mockResolvedValue(days.map((d) => ({ userId: 'me', date: new Date(`${d}T00:00:00Z`), packageName: 'ig', foregroundMs: 7_200_000 })));
    t.prisma.monitoredApp.findMany.mockResolvedValue([{ userId: 'me', packageName: 'ig', label: 'Instagram', countsAsDistraction: true }]);
    const r = await t.rankings.get('me', 'g', 'SCREEN_TIME', undefined, now);
    expect(r.entries[0]).toMatchObject({ user: { id: 'me' }, position: 1, score: 480, status: 'RANKED' });
    expect(r.entries.find((e) => e.user.id === 'midweek')).toMatchObject({ position: null, score: null, status: 'INCOMPLETE_DATA' });
    expect(t.prisma.rankingSnapshot.upsert).not.toHaveBeenCalled(); // running week is not cached
  });

  it('closed week: computed once and snapshotted; snapshot reused', async () => {
    const t = build();
    setupGroup(t);
    await t.rankings.get('me', 'g', 'XP', '2026-11-23', now);
    expect(t.prisma.rankingSnapshot.upsert).toHaveBeenCalled();
    t.prisma.rankingSnapshot.findUnique.mockResolvedValue({ entries: [{ userId: 'me', position: 1, score: 5, status: 'RANKED' }] });
    t.prisma.xpLedgerEntry.groupBy.mockClear();
    const r = await t.rankings.get('me', 'g', 'XP', '2026-11-23', now);
    expect(t.prisma.xpLedgerEntry.groupBy).not.toHaveBeenCalled();
    expect(r.entries[0]).toMatchObject({ position: 1, score: 5 });
  });

  it('rejects non-Monday / future periodStart and non-members', async () => {
    const t = build();
    setupGroup(t);
    await expectHttp(t.rankings.get('me', 'g', 'XP', '2026-12-01', now), 400);
    await expectHttp(t.rankings.get('me', 'g', 'XP', '2026-12-07', now), 400);
    t.prisma.groupMember.findUnique.mockResolvedValue(null);
    await expectHttp(t.rankings.get('me', 'g', 'XP', undefined, now), 404);
  });
});

// ───────────────────────────── Groups

describe('GroupsService', () => {
  it('member goals endpoint hides PRIVATE goals, PERCENT_ONLY without title', async () => {
    const t = build();
    t.prisma.groupMember.findUnique.mockResolvedValue({ groupId: 'g', userId: 'x', leftAt: null });
    t.prisma.groupMember.findMany.mockResolvedValue([
      { groupId: 'g', userId: 'me', leftAt: null },
      { groupId: 'g', userId: 'them', leftAt: null },
    ]);
    t.prisma.goal.findMany.mockResolvedValue([goalRow('g1', 'Sekretny cel', 'PRIVATE'), goalRow('g2', 'Procentowy', 'PERCENT_ONLY'), goalRow('g3', 'Jawny', 'FULL')]);
    const res = await t.groups.memberGoals('me', 'g', 'them');
    const json = JSON.stringify(res);
    expect(json).not.toContain('Sekretny cel');
    expect(json).not.toContain('Procentowy');
    expect(json).toContain('Jawny');
    expect(res.goals).toHaveLength(2);
  });

  it('member screen time with PRIVATE visibility → NOT_SHARED without loading data', async () => {
    const t = build();
    t.prisma.groupMember.findUnique.mockResolvedValue({ groupId: 'g', userId: 'x', leftAt: null });
    t.prisma.userSettings.findMany.mockResolvedValue([{ userId: 'them', screenTimeVisibility: 'PRIVATE', timezone: 'Europe/Warsaw', tauntsEnabled: true, groupRoastOptIn: true, trackingConsent: true }]);
    const res = await t.groups.memberScreenTime('me', 'g', 'them');
    expect(res.status).toBe('NOT_SHARED');
    expect(t.prisma.screenTimeDaily.findMany).not.toHaveBeenCalled();
  });

  it('leave keeps membership row (leftAt) and transfers ownership to oldest member', async () => {
    const t = build();
    t.prisma.groupMember.findUnique.mockResolvedValue({ groupId: 'g', userId: 'me', leftAt: null, role: 'OWNER' });
    t.prisma.groupMember.findFirst.mockResolvedValue({ groupId: 'g', userId: 'old', leftAt: null });
    await t.groups.leave('me', 'g');
    expect(t.prisma.groupMember.update).toHaveBeenCalledWith({ where: { groupId_userId: { groupId: 'g', userId: 'me' } }, data: expect.objectContaining({ leftAt: expect.any(Date) }) });
    expect(t.prisma.group.update).toHaveBeenCalledWith({ where: { id: 'g' }, data: { ownerId: 'old' } });
    expect(t.prisma.groupMember.delete).not.toHaveBeenCalled();
  });
});
