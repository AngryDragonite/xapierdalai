import { setupGoals, setNow, op } from './goals.test-setup';

describe('ProgressService', () => {
  beforeEach(() => setNow('2026-12-04T10:00:00Z'));

  it('replaying the same clientOpId is idempotent and returns the original result with duplicate:true', async () => {
    const { goals, progress, prisma, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Pisać pracę', type: 'ONE_TIME', checkpoints: [{ title: 'Rozdział 1' }, { title: 'Rozdział 2' }] });
    const cp = g.checkpoints[0].id;
    const o = op('11111111-aaaa');

    const first = await progress.completeCheckpoint(userId, g.id, cp, o);
    const second = await progress.completeCheckpoint(userId, g.id, cp, o);

    expect(first.duplicate).toBe(false);
    expect(first.goal.progress).toBe(0.5);
    expect(second.duplicate).toBe(true);
    expect(second.goal).toEqual(first.goal);
    expect(await prisma.progressEntry.count({ where: { userId } })).toBe(1);
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'CHECKPOINT_DONE', checkpointId: cp }));
    expect(stubs.gamification.onEvent.mock.calls.filter((c: unknown[]) => (c[0] as { kind: string }).kind === 'CHECKPOINT_DONE')).toHaveLength(1);
    expect(stubs.activity.publish).toHaveBeenCalledWith(userId, 'TASK_DONE', { percent: 50 }, g.id);
  });

  it('handles the race where the entry exists but no stored response yet (P2002 path)', async () => {
    const { goals, progress, prisma, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'X', type: 'ONE_TIME', checkpoints: [{ title: 'a' }] });
    // simulate a concurrent request that committed the entry but has not stored the response
    await prisma.progressEntry.create({ data: { userId, goalId: g.id, kind: 'CHECKPOINT_DONE', checkpointId: g.checkpoints[0].id, clientOpId: 'race-op-123' } });
    const res = await progress.completeCheckpoint(userId, g.id, g.checkpoints[0].id, op('race-op-123'));
    expect(res.duplicate).toBe(true);
    expect(await prisma.progressEntry.count({ where: { userId } })).toBe(1);
  });

  it('rejects reuse of a clientOpId for a different operation', async () => {
    const { goals, progress, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'X', type: 'ONE_TIME', checkpoints: [{ title: 'a' }, { title: 'b' }] });
    await progress.completeCheckpoint(userId, g.id, g.checkpoints[0].id, op('same-op-abc'));
    await expect(progress.completeCheckpoint(userId, g.id, g.checkpoints[1].id, op('same-op-abc'))).rejects.toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' });
  });

  it('undo is append-only: new entry + revertedAt on the original, revertsEntryId passed to gamification', async () => {
    const { goals, progress, prisma, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'X', type: 'ONE_TIME', checkpoints: [{ title: 'a' }] });
    const cp = g.checkpoints[0].id;
    await progress.completeCheckpoint(userId, g.id, cp, op());
    const undo = await progress.uncompleteCheckpoint(userId, g.id, cp, op());

    expect(undo.goal.progress).toBe(0);
    const entries = await prisma.progressEntry.findMany({ where: { goalId: g.id }, orderBy: { occurredAt: 'asc' } });
    expect(entries.map((e: { kind: string }) => e.kind).sort()).toEqual(['CHECKPOINT_DONE', 'CHECKPOINT_UNDONE']);
    const done = entries.find((e: { kind: string }) => e.kind === 'CHECKPOINT_DONE');
    expect(done.revertedAt).not.toBeNull();
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'CHECKPOINT_UNDONE', revertsEntryId: done.id }));
    await expect(progress.uncompleteCheckpoint(userId, g.id, cp, op())).rejects.toMatchObject({ code: 'CHECKPOINT_NOT_COMPLETED' });
  });

  it('recurring: completions fill the cycle, CYCLE_COMPLETED emitted once, undo reopens it', async () => {
    const { goals, progress, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Siłownia', type: 'RECURRING', recurrence: { period: 'WEEK', timesPerPeriod: 2 } });
    await progress.completeGoal(userId, g.id, op());
    const r2 = await progress.completeGoal(userId, g.id, op());
    expect(r2.goal.currentCycle).toMatchObject({ achieved: 2, target: 2, completed: true, periodStart: '2026-11-30', periodEnd: '2026-12-06' });
    const cycleEvents = stubs.gamification.onEvent.mock.calls.filter((c: unknown[]) => (c[0] as { kind: string }).kind === 'CYCLE_COMPLETED');
    expect(cycleEvents).toHaveLength(1);
    await expect(progress.completeGoal(userId, g.id, op())).rejects.toMatchObject({ code: 'CYCLE_ALREADY_COMPLETED' });

    const undo = await progress.uncompleteGoal(userId, g.id, op());
    expect(undo.goal.currentCycle).toMatchObject({ achieved: 1, completed: false });
  });

  it('daily TIME_BASED cycle emits CYCLE_COMPLETED when target is reached', async () => {
    const { goals, progress, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Nauka', type: 'TIME_BASED', targetValue: 60 });
    await progress.addProgress(userId, g.id, { ...op(), value: 30 });
    const r = await progress.addProgress(userId, g.id, { ...op(), value: 30 });
    expect(r.goal.progress).toBe(1);
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'CYCLE_COMPLETED', goalId: g.id }));
    expect(stubs.notifications.onUserEvent).toHaveBeenCalledWith(userId, 'DAY_PLAN_DONE', expect.any(Object));
  });

  it('rejects impossible values (>24h of minutes in a day) and flags an anomaly', async () => {
    const { goals, progress, stubs, prisma, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Nauka', type: 'TIME_BASED', targetValue: 600 });
    await progress.addProgress(userId, g.id, { ...op(), value: 1000 });
    await expect(progress.addProgress(userId, g.id, { ...op(), value: 500 })).rejects.toMatchObject({ code: 'IMPOSSIBLE_VALUE' });
    expect(stubs.gamification.flagAnomaly).toHaveBeenCalledWith(userId, 'IMPOSSIBLE_PROGRESS_VALUE', expect.any(Object));
    await expect(progress.addProgress(userId, g.id, { ...op(), value: -5 })).rejects.toMatchObject({ code: 'INVALID_VALUE' });
    expect(await prisma.progressEntry.count({ where: { goalId: g.id } })).toBe(1);
  });

  it('client clock far from server time → anomaly flagged but op accepted', async () => {
    const { goals, progress, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Czytać', type: 'QUANTITATIVE', targetValue: 300, unit: 'stron' });
    const r = await progress.addProgress(userId, g.id, { clientOpId: 'skewed-op-1', clientTimestamp: '2026-12-01T10:00:00Z', value: 10 });
    expect(r.duplicate).toBe(false);
    expect(stubs.gamification.flagAnomaly).toHaveBeenCalledWith(userId, 'CLIENT_CLOCK_SKEW', expect.any(Object));
  });

  it('non-periodic QUANTITATIVE auto-completes at target → LONG_GOAL_DONE; uncomplete reopens', async () => {
    const { goals, progress, stubs, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Czytać', type: 'QUANTITATIVE', targetValue: 100, unit: 'stron' });
    const r = await progress.addProgress(userId, g.id, { ...op(), value: 120 });
    expect(r.goal.status).toBe('COMPLETED');
    expect(stubs.activity.publish).toHaveBeenCalledWith(userId, 'LONG_GOAL_DONE', expect.any(Object), g.id);
    const u = await progress.uncompleteGoal(userId, g.id, op());
    expect(u.goal.status).toBe('ACTIVE');
  });

  it('manual progress on SCREEN_TIME_LIMIT is not allowed', async () => {
    const { goals, progress, userId } = await setupGoals();
    const g = await goals.create(userId, { title: 'Mniej IG', type: 'SCREEN_TIME_LIMIT', targetValue: 30, limitedPackages: ['com.instagram.android'] });
    await expect(progress.addProgress(userId, g.id, { ...op(), value: 5 })).rejects.toMatchObject({ code: 'OPERATION_NOT_SUPPORTED' });
    await expect(progress.completeGoal(userId, g.id, op())).rejects.toMatchObject({ code: 'OPERATION_NOT_SUPPORTED' });
  });
});
