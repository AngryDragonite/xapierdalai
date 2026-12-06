import { computeWeeklyTitles, TitleInput } from './titles';

const t = (over: Partial<TitleInput> & { userId: string }): TitleInput => ({
  screenStatus: 'COMPLETE',
  totalMinutes: 300,
  socialMinutes: 200,
  metaMinutes: 100,
  nightMinutes: 40,
  completionPercent: 50,
  prevCompletionPercent: 50,
  activityCount: 5,
  postponedCount: 0,
  ...over,
});
const codes = (res: { userId: string; code: string }[], uid: string) => res.filter((r) => r.userId === uid).map((r) => r.code).sort();

describe('weekly titles', () => {
  it('awards screen-time titles only among members with complete data; DIGITAL_MONK never for missing data', () => {
    const res = computeWeeklyTitles([
      t({ userId: 'a', totalMinutes: 900, socialMinutes: 700, nightMinutes: 200 }),
      t({ userId: 'b', totalMinutes: 200, socialMinutes: 100, nightMinutes: 10 }),
      t({ userId: 'missing', screenStatus: 'MISSING', totalMinutes: 0, socialMinutes: 0, metaMinutes: 0, nightMinutes: 0 }),
      t({ userId: 'partial', screenStatus: 'PARTIAL', totalMinutes: 5, socialMinutes: 5, metaMinutes: 0, nightMinutes: 0 }),
    ]);
    expect(codes(res, 'a')).toEqual(expect.arrayContaining(['BRAINROT_KING', 'NIGHT_SCROLLER', 'SCROLL_CEO']));
    expect(codes(res, 'b')).toContain('DIGITAL_MONK');
    for (const uid of ['missing', 'partial']) {
      expect(codes(res, uid).filter((c) => ['DIGITAL_MONK', 'BRAINROT_KING', 'SCROLL_CEO', 'NIGHT_SCROLLER', 'META_EMPLOYEE'].includes(c))).toEqual([]);
    }
  });

  it('gives no comparative screen-time titles when fewer than 2 members have complete data', () => {
    const res = computeWeeklyTitles([t({ userId: 'a', totalMinutes: 900 }), t({ userId: 'b', screenStatus: 'MISSING', totalMinutes: 0 })]);
    expect(res.filter((r) => ['DIGITAL_MONK', 'SCROLL_CEO'].includes(r.code))).toEqual([]);
  });

  it('trend, machine, ghost and excuse titles', () => {
    const res = computeWeeklyTitles([
      t({ userId: 'fall', completionPercent: 20, prevCompletionPercent: 80, activityCount: 1, postponedCount: 3 }),
      t({ userId: 'rise', completionPercent: 90, prevCompletionPercent: 30, activityCount: 9 }),
      t({ userId: 'flat', completionPercent: 50, prevCompletionPercent: null, activityCount: 5 }),
    ]);
    expect(codes(res, 'fall')).toEqual(expect.arrayContaining(['EMPIRE_FALL', 'GHOST', 'EXCUSE_MINISTER']));
    expect(codes(res, 'rise')).toEqual(expect.arrayContaining(['REDEMPTION_ARC', 'MACHINE']));
  });

  it('does not award when everyone is tied or below thresholds', () => {
    const res = computeWeeklyTitles([t({ userId: 'a' }), t({ userId: 'b' })]);
    expect(res.find((r) => r.code === 'GHOST')).toBeUndefined();
    expect(res.find((r) => r.code === 'MACHINE')).toBeUndefined();
  });
});
