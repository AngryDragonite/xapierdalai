import { computeWeeklyTitles, TitleInput } from './titles';

const t = (over: Partial<TitleInput> & { userId: string }): TitleInput => ({
  screenStatus: 'COMPLETE',
  totalMinutes: 600,
  distractionMinutes: 500,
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
      t({ userId: 'a', distractionMinutes: 900, socialMinutes: 700, nightMinutes: 200 }),
      t({ userId: 'b', distractionMinutes: 200, socialMinutes: 100, nightMinutes: 10 }),
      t({ userId: 'missing', screenStatus: 'MISSING', distractionMinutes: 0, socialMinutes: 0, metaMinutes: 0, nightMinutes: 0 }),
      t({ userId: 'partial', screenStatus: 'PARTIAL', distractionMinutes: 5, socialMinutes: 5, metaMinutes: 0, nightMinutes: 0 }),
    ]);
    expect(codes(res, 'a')).toEqual(['BRAINROT_KING']);
    expect(codes(res, 'b')).toEqual(['DIGITAL_MONK']);
    for (const uid of ['missing', 'partial']) {
      expect(codes(res, uid).filter((c) => ['DIGITAL_MONK', 'BRAINROT_KING', 'SCROLL_CEO', 'NIGHT_SCROLLER', 'META_EMPLOYEE'].includes(c))).toEqual([]);
    }
  });

  it('gives every member at most one title, by priority', () => {
    const res = computeWeeklyTitles([
      t({ userId: 'fall', completionPercent: 20, prevCompletionPercent: 80, activityCount: 1, postponedCount: 3, distractionMinutes: 1500, socialMinutes: 900, nightMinutes: 300 }),
      t({ userId: 'other', distractionMinutes: 600 }),
    ]);
    expect(codes(res, 'fall')).toEqual(['EMPIRE_FALL']);
    expect(new Set(res.map((r) => r.userId)).size).toBe(res.length);
  });

  it('DIGITAL_MONK has a fixed threshold – being the least bad is not enough', () => {
    const res = computeWeeklyTitles([t({ userId: 'a', distractionMinutes: 2000 }), t({ userId: 'b', distractionMinutes: 939 })]);
    expect(res.find((r) => r.code === 'DIGITAL_MONK')).toBeUndefined();
  });

  it('positive titles use fixed thresholds and can go to several members', () => {
    const res = computeWeeklyTitles([
      t({ userId: 'm1', completionPercent: 95, prevCompletionPercent: 90 }),
      t({ userId: 'm2', completionPercent: 85, prevCompletionPercent: 85 }),
      t({ userId: 'rise', completionPercent: 70, prevCompletionPercent: 30 }),
    ]);
    expect(codes(res, 'm1')).toEqual(['MACHINE']);
    expect(codes(res, 'm2')).toEqual(['MACHINE']);
    expect(codes(res, 'rise')).toEqual(['REDEMPTION_ARC']);
  });

  it('trend, ghost and excuse titles', () => {
    const res = computeWeeklyTitles([
      t({ userId: 'fall', completionPercent: 20, prevCompletionPercent: 80, activityCount: 4 }),
      t({ userId: 'ghost', activityCount: 1 }),
      t({ userId: 'excuse', postponedCount: 2, activityCount: 5 }),
    ]);
    expect(codes(res, 'fall')).toEqual(['EMPIRE_FALL']);
    expect(codes(res, 'ghost')).toEqual(['GHOST']);
    expect(codes(res, 'excuse')).toEqual(['EXCUSE_MINISTER']);
  });

  it('does not award when everyone is tied or below thresholds', () => {
    const res = computeWeeklyTitles([t({ userId: 'a' }), t({ userId: 'b' })]);
    expect(res.find((r) => r.code === 'GHOST')).toBeUndefined();
    expect(res.find((r) => r.code === 'MACHINE')).toBeUndefined();
  });
});
