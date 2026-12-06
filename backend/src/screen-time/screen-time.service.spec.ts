import { setupGoals, setNow } from '../goals/goals.test-setup';
import { ScreenTimeService } from './screen-time.service';

const IG = 'com.instagram.android';
const hourlyFor = (ms: number) => {
  const h = Array(24).fill(0);
  let rest = ms;
  for (let i = 0; i < 24 && rest > 0; i++) {
    h[i] = Math.min(rest, 3_600_000);
    rest -= h[i];
  }
  return h;
};
const upload = (p: Partial<{ date: string; foregroundMs: number; complete: boolean; permissionGranted: boolean; deviceId: string }> = {}) => ({
  deviceId: p.deviceId ?? 'dev-1',
  date: p.date ?? '2026-12-04',
  permissionGranted: p.permissionGranted ?? true,
  collectedAt: '2026-12-04T15:00:00Z',
  complete: p.complete ?? true,
  apps: [{ packageName: IG, foregroundMs: p.foregroundMs ?? 0, launches: 1, longestSessionMs: 0, nightMs: 0, hourlyMs: hourlyFor(p.foregroundMs ?? 0) }],
});

async function setup() {
  const ctx = await setupGoals('Europe/Warsaw');
  await ctx.prisma.userSettings.update({ where: { userId: ctx.userId }, data: { trackingConsent: true } });
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  const st = new ScreenTimeService(ctx.prisma as any, ctx.cycles, ctx.stubs.gamification as any, ctx.stubs.notifications as any, ctx.stubs.ai as any);
  return { ...ctx, st };
}

describe('ScreenTimeService', () => {
  beforeEach(() => setNow('2026-12-04T15:00:00Z')); // 16:00 Warsaw

  it('without tracking consent nothing is stored', async () => {
    const { st, prisma, userId } = await setup();
    await prisma.userSettings.update({ where: { userId }, data: { trackingConsent: false } });
    expect(await st.upload(userId, upload({ foregroundMs: 60_000 }))).toEqual({ accepted: false, completeness: 'NO_PERMISSION' });
    expect(await prisma.screenTimeDaily.count({})).toBe(0);
  });

  it('rejects future dates, too old dates and more usage than elapsed today', async () => {
    const { st, stubs, userId } = await setup();
    await expect(st.upload(userId, upload({ date: '2026-12-05' }))).rejects.toMatchObject({ code: 'DATE_IN_FUTURE' });
    await expect(st.upload(userId, upload({ date: '2026-10-01' }))).rejects.toMatchObject({ code: 'DATE_TOO_OLD' });
    // 16:00 local → at most 16h elapsed
    await expect(st.upload(userId, upload({ foregroundMs: 17 * 3_600_000 }))).rejects.toMatchObject({ code: 'SCREEN_TIME_INVALID' });
    expect(stubs.gamification.flagAnomaly).toHaveBeenCalledWith(userId, 'IMPOSSIBLE_SCREEN_TIME', expect.any(Object));
  });

  it('0 minutes with complete data is COMPLETE, a day without data is MISSING, no permission is NO_PERMISSION', async () => {
    const { st, userId } = await setup();
    expect(await st.upload(userId, upload({ foregroundMs: 0 }))).toEqual({ accepted: true, completeness: 'COMPLETE' });
    expect(await st.upload(userId, upload({ date: '2026-12-02', permissionGranted: false }))).toEqual({ accepted: true, completeness: 'NO_PERMISSION' });
    const week = await st.summary(userId, 'WEEK', '2026-12-04');
    expect(week.from).toBe('2026-11-30');
    expect(week.days.map((d) => d.completeness)).toEqual(['MISSING', 'MISSING', 'NO_PERMISSION', 'MISSING', 'COMPLETE']);
    expect(week.completeness).toBe('PARTIAL');
    expect(week.previousTotalMs).toBeNull();
  });

  it('upserts per device, sums devices, flags decreases, flags clock skew', async () => {
    const { st, stubs, userId } = await setup();
    await st.upload(userId, upload({ foregroundMs: 30 * 60_000 }));
    await st.upload(userId, { ...upload({ foregroundMs: 10 * 60_000 }), collectedAt: '2026-12-04T12:00:00Z' });
    expect(stubs.gamification.flagAnomaly).toHaveBeenCalledWith(userId, 'SCREEN_TIME_DECREASED', expect.any(Object));
    expect(stubs.gamification.flagAnomaly).toHaveBeenCalledWith(userId, 'CLOCK_SKEW', expect.any(Object));
    await st.upload(userId, upload({ foregroundMs: 5 * 60_000, deviceId: 'dev-2' }));
    const day = await st.summary(userId, 'DAY');
    expect(day.totalMs).toBe(15 * 60_000);
  });

  it('updates SCREEN_TIME_LIMIT cycles automatically and notifies LIMIT_EXCEEDED once', async () => {
    const { st, goals, stubs, userId } = await setup();
    const g = await goals.create(userId, { title: 'Mniej IG', type: 'SCREEN_TIME_LIMIT', targetValue: 30, limitedPackages: [IG] });
    expect(g.currentCycle).toMatchObject({ target: 30, achieved: 0 });

    await st.upload(userId, upload({ foregroundMs: 20 * 60_000 }));
    let dto = await goals.getOne(userId, g.id);
    expect(dto.currentCycle).toMatchObject({ achieved: 20, completed: false });
    expect(stubs.notifications.onUserEvent).not.toHaveBeenCalledWith(userId, 'LIMIT_EXCEEDED', expect.anything());

    await st.upload(userId, upload({ foregroundMs: 40 * 60_000 }));
    await st.upload(userId, upload({ foregroundMs: 50 * 60_000 }));
    dto = await goals.getOne(userId, g.id);
    expect(dto.currentCycle).toMatchObject({ achieved: 50 });
    expect(dto.progress).toBe(0);
    const limitCalls = stubs.notifications.onUserEvent.mock.calls.filter((c: unknown[]) => c[1] === 'LIMIT_EXCEEDED');
    expect(limitCalls).toHaveLength(1);
    const summary = await st.summary(userId, 'DAY');
    expect(summary.exceededLimits).toEqual([{ packageName: IG, label: 'Mniej IG', usedMinutes: 50, limitMinutes: 30 }]);
  });

  it('a limit cycle within the limit is completed after the day ends only if data was complete', async () => {
    const { st, goals, stubs, prisma, userId } = await setup();
    const g = await goals.create(userId, { title: 'Mniej IG', type: 'SCREEN_TIME_LIMIT', targetValue: 30, limitedPackages: [IG] });
    await st.upload(userId, upload({ foregroundMs: 10 * 60_000, complete: true }));
    setNow('2026-12-05T09:00:00Z');
    await goals.getOne(userId, g.id);
    const cycles = await prisma.goalCycle.findMany({ where: { goalId: g.id }, orderBy: { periodStart: 'asc' } });
    expect(cycles[0]).toMatchObject({ completed: true, dataComplete: true });
    expect(cycles[1]).toMatchObject({ completed: false, dataComplete: false });
    expect(stubs.gamification.onEvent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'CYCLE_COMPLETED', cycleId: cycles[0].id }));
  });
});
