import { setupGoals, setNow, op } from './goals.test-setup';

describe('GoalsService', () => {
  beforeEach(() => setNow('2026-12-04T10:00:00Z'));

  it('validates per type', async () => {
    const { goals, userId } = await setupGoals();
    await expect(goals.create(userId, { title: 'x', type: 'RECURRING' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(goals.create(userId, { title: 'x', type: 'QUANTITATIVE', targetValue: 10 })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(goals.create(userId, { title: 'x', type: 'SCREEN_TIME_LIMIT', targetValue: 30 })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(goals.create(userId, { title: 'x', type: 'TIME_BASED', targetValue: 2000 })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    const ok = await goals.create(userId, { title: 'x', type: 'TIME_BASED', targetValue: 60 });
    expect(ok).toMatchObject({ unit: 'minutes', recurrence: { period: 'DAY', timesPerPeriod: 1 }, version: 1 });
  });

  it('lowering the target does not change the current cycle; new target applies from the next cycle', async () => {
    const { goals, progress, prisma, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Nauka', type: 'TIME_BASED', targetValue: 60 });
    await progress.addProgress(userId, g.id, { ...op(), value: 30 });

    setNow('2026-12-04T15:00:00Z');
    const patched = await goals.update(userId, g.id, { targetValue: 30 });
    expect(patched.version).toBe(2);
    expect(patched.targetValue).toBe(30);
    expect(patched.currentCycle).toMatchObject({ target: 60, achieved: 30, completed: false });
    expect(patched.progress).toBe(0.5);
    const versions = await prisma.goalVersion.findMany({ where: { goalId: g.id } });
    expect(versions.map((v: { version: number }) => v.version).sort()).toEqual([1, 2]);
    expect(versions.find((v: { version: number }) => v.version === 2).snapshot.targetValue).toBe(30);

    setNow('2026-12-05T08:00:00Z');
    const tomorrow = await goals.getOne(userId, g.id);
    expect(tomorrow.currentCycle).toMatchObject({ periodStart: '2026-12-05', target: 30, achieved: 0 });
    const history = await goals.history(userId, g.id);
    expect(history.cycles.map((c) => c.periodStart)).toEqual(['2026-12-05', '2026-12-04']);
  });

  it('a cycle created after a same-day PATCH still uses the plan valid at period start', async () => {
    const { goals, userId, prisma } = await setupGoals();
    setNow('2026-12-03T10:00:00Z');
    const g = await goals.create(userId, { title: 'Siłownia', type: 'RECURRING', recurrence: { period: 'WEEK', timesPerPeriod: 4 } });
    await prisma.goalCycle.deleteMany({ where: { goalId: g.id } }); // as if no cycle was ever read this week
    setNow('2026-12-04T10:00:00Z');
    const patched = await goals.update(userId, g.id, { recurrence: { period: 'WEEK', timesPerPeriod: 1 } });
    expect(patched.currentCycle).toMatchObject({ target: 4 });
  });

  it('week cycles follow the user timezone across the week boundary', async () => {
    const { goals, userId } = await setupGoals('Europe/Warsaw');
    setNow('2026-12-06T22:30:00Z'); // Sunday 23:30 in Warsaw
    const g = await goals.create(userId, { title: 'Bieganie', type: 'RECURRING', recurrence: { period: 'WEEK', timesPerPeriod: 3 } });
    expect(g.currentCycle).toMatchObject({ periodStart: '2026-11-30', periodEnd: '2026-12-06' });
    setNow('2026-12-06T23:30:00Z'); // Monday 00:30 in Warsaw, still Sunday in UTC
    const next = await goals.getOne(userId, g.id);
    expect(next.currentCycle).toMatchObject({ periodStart: '2026-12-07', periodEnd: '2026-12-13', achieved: 0 });
  });

  it('same instant, different timezone → different cycle', async () => {
    const { goals, userId } = await setupGoals('America/New_York');
    setNow('2026-12-06T23:30:00Z'); // Sunday 18:30 in New York
    const g = await goals.create(userId, { title: 'Bieganie', type: 'RECURRING', recurrence: { period: 'WEEK', timesPerPeriod: 3 } });
    expect(g.currentCycle?.periodStart).toBe('2026-11-30');
  });

  it('soft delete keeps the row and emits GOAL_DELETED; type is immutable; status transitions validated', async () => {
    const { goals, prisma, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'X', type: 'ONE_TIME' });
    await expect(goals.update(userId, g.id, { type: 'RECURRING' })).rejects.toMatchObject({ code: 'GOAL_TYPE_IMMUTABLE' });
    await expect(goals.update(userId, g.id, { status: 'COMPLETED' })).rejects.toMatchObject({ code: 'USE_COMPLETE_ENDPOINT' });
    expect((await goals.update(userId, g.id, { status: 'SUSPENDED' })).status).toBe('SUSPENDED');
    await goals.remove(userId, g.id);
    expect((await prisma.goal.findUnique({ where: { id: g.id } })).deletedAt).not.toBeNull();
    await expect(goals.getOne(userId, g.id)).rejects.toMatchObject({ code: 'GOAL_NOT_FOUND' });
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith({ kind: 'GOAL_DELETED', userId, goalId: g.id });
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith({ kind: 'GOAL_CREATED', userId, goalId: g.id });
  });

  it("today's plan respects rest weekdays and rest days", async () => {
    const { goals, prisma, userId } = await setupGoals();
    await goals.create(userId, { title: 'A', type: 'RECURRING', recurrence: { period: 'DAY', timesPerPeriod: 1 } });
    await goals.create(userId, { title: 'B', type: 'RECURRING', recurrence: { period: 'DAY', timesPerPeriod: 1 }, restWeekdays: [5] }); // Friday
    let plan = await goals.getTodayPlan(userId);
    expect(plan.items.map((i) => i.title)).toEqual(['A']);
    await prisma.restDay.create({ data: { userId, date: new Date('2026-12-04T00:00:00Z'), goalId: null } });
    plan = await goals.getTodayPlan(userId);
    expect(plan).toMatchObject({ items: [], isRestDay: true });
  });
});
