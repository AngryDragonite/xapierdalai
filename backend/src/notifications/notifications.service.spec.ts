import { localParts } from './local-time';
import { KIND_SLOT } from './notifications.config';
import { NotificationsService, sanitizeEventFacts } from './notifications.service';

function setup(opts: { used?: number; slots?: number; dup?: boolean; settings?: Record<string, unknown> } = {}) {
  const settings = {
    userId: 'u1',
    timezone: 'Europe/Warsaw',
    notificationsEnabled: true,
    dailyNotificationBudget: 5,
    notificationWindowStart: 0,
    notificationWindowEnd: 1440,
    quietHours: [],
    personality: 'GENERAL',
    roastLevel: 3,
    ...opts.settings,
  };
  const prisma = {
    userSettings: { findUnique: jest.fn().mockResolvedValue(settings) },
    restDay: { findFirst: jest.fn().mockResolvedValue(null) },
    goal: { findUnique: jest.fn().mockResolvedValue(null) },
    aiMessage: {
      findFirst: jest.fn(async ({ where }: { where: { kind: unknown } }) => {
        if (where.kind === KIND_SLOT) return (opts.slots ?? 0) > 0 ? { id: 'slot-last' } : null;
        return opts.dup ? { id: 'dup' } : null;
      }),
      count: jest.fn(async ({ where }: { where: { kind: unknown } }) => (where.kind === KIND_SLOT ? opts.slots ?? 0 : opts.used ?? 0)),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      create: jest.fn(async ({ data }: { data: Record<string, unknown> }) => ({ id: 'n1', ...data })),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const ai = { generateText: jest.fn().mockResolvedValue({ content: 'ŻOŁNIERZU!', isFallback: false, model: 'm', inputTokens: 1, outputTokens: 1 }) };
  const context = {
    build: jest.fn().mockResolvedValue({ profile: { personality: 'GENERAL', roastLevel: 3 }, facts: {}, forbiddenStrings: [] }),
  };
  const push = { sendToUser: jest.fn().mockResolvedValue(1) };
  const svc = new NotificationsService(prisma as never, ai as never, context as never, push as never);
  return { svc, prisma, ai, push };
}

describe('NotificationsService.onUserEvent', () => {
  it('sends an immediate event now and counts it against the daily budget', async () => {
    const { svc, prisma, push } = setup({ used: 1, slots: 2 });
    await svc.onUserEvent('u1', 'LIMIT_EXCEEDED', { goalId: undefined, appLabel: 'Instagram', usedMinutes: 95 });
    expect(prisma.aiMessage.create).toHaveBeenCalledTimes(1);
    expect(prisma.aiMessage.create.mock.calls[0][0].data).toMatchObject({ kind: 'NOTIFICATION', trigger: 'LIMIT_EXCEEDED' });
    expect(push.sendToUser).toHaveBeenCalledTimes(1);
    expect(prisma.aiMessage.deleteMany).not.toHaveBeenCalled();
  });

  it('cancels the latest planned slot when the event would exceed the budget', async () => {
    const { svc, prisma } = setup({ used: 3, slots: 2 });
    await svc.onUserEvent('u1', 'STREAK_LOST');
    expect(prisma.aiMessage.deleteMany).toHaveBeenCalledWith({ where: { id: 'slot-last', kind: KIND_SLOT } });
    expect(prisma.aiMessage.create).toHaveBeenCalledTimes(1);
  });

  it('drops the event when the budget is exhausted', async () => {
    const { svc, prisma, push } = setup({ used: 5, slots: 0 });
    await svc.onUserEvent('u1', 'LIMIT_EXCEEDED');
    expect(prisma.aiMessage.create).not.toHaveBeenCalled();
    expect(push.sendToUser).not.toHaveBeenCalled();
  });

  it('dedupes the same trigger within a day', async () => {
    const { svc, prisma } = setup({ dup: true });
    await svc.onUserEvent('u1', 'LIMIT_EXCEEDED');
    expect(prisma.aiMessage.create).not.toHaveBeenCalled();
  });

  it('defers to the next allowed minute during quiet hours (no push now)', async () => {
    const m = localParts(new Date(), 'Europe/Warsaw').minuteOfDay;
    const { svc, prisma, push } = setup({ settings: { quietHours: [{ startMinute: m, endMinute: (m + 30) % 1440 }] } });
    await svc.onUserEvent('u1', 'LIMIT_EXCEEDED');
    const data = prisma.aiMessage.create.mock.calls[0][0].data;
    expect((data.scheduledFor as Date).getTime()).toBeGreaterThan(Date.now());
    expect(push.sendToUser).not.toHaveBeenCalled();
  });

  it('does nothing when notifications are disabled or the goal rests today', async () => {
    const off = setup({ settings: { notificationsEnabled: false } });
    await off.svc.onUserEvent('u1', 'LIMIT_EXCEEDED');
    expect(off.prisma.aiMessage.create).not.toHaveBeenCalled();

    const rest = setup();
    rest.prisma.restDay.findFirst.mockResolvedValue({ id: 'r' });
    await rest.svc.onUserEvent('u1', 'STREAK_AT_RISK', { goalId: 'g1' });
    expect(rest.prisma.aiMessage.create).not.toHaveBeenCalled();
  });

  it('queues low-priority triggers for the next slot instead of sending', async () => {
    const { svc, prisma } = setup();
    await svc.onUserEvent('u1', 'TASK_DONE', { goalId: 'g1' });
    expect(prisma.aiMessage.create).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    const { svc, prisma } = setup();
    prisma.userSettings.findUnique.mockRejectedValue(new Error('db down'));
    await expect(svc.onUserEvent('u1', 'LIMIT_EXCEEDED')).resolves.toBeUndefined();
  });

  it('strips ids from event facts before they reach the model', () => {
    expect(sanitizeEventFacts({ goalId: 'x', clientOpId: 'y', appLabel: 'IG', usedMinutes: 40, nested: { a: 1 } })).toEqual({ appLabel: 'IG', usedMinutes: 40 });
  });
});
