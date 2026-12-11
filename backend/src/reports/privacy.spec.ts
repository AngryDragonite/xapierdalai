import { privateStringsOf, toShareableMember } from './privacy';
import { buildReportSystemPrompt, buildReportUserPrompt } from './report-prompt';
import { member } from './report-fixtures.helper-spec';
import { goalWeekPercent, weekRange } from './report-stats.service';

describe('report privacy filter', () => {
  const m = member({
    userId: 'u1',
    goals: [
      { title: 'Terapia u psychologa', type: 'RECURRING', visibility: 'PRIVATE', weekPercent: 100 },
      { title: 'Tajny projekt Zeta', type: 'ONE_TIME', visibility: 'PERCENT_ONLY', weekPercent: 30 },
      { title: 'Drugi tajny projekt', type: 'ONE_TIME', visibility: 'PERCENT_ONLY', weekPercent: 0 },
      { title: 'Bieganie 3x w tygodniu', type: 'RECURRING', visibility: 'FULL', weekPercent: 66 },
    ],
  });

  it('never puts PRIVATE or PERCENT_ONLY goal titles into the prompt payload', () => {
    const s = toShareableMember(m, ['MACHINE']);
    const input = { groupName: 'Ekipa', periodStart: '2026-11-30', periodEnd: '2026-12-06', personality: 'GENERAL' as const, groupLevel: 3 as const, members: [s], previousReports: [] };
    const prompt = buildReportSystemPrompt(input) + buildReportUserPrompt(input);
    expect(prompt).not.toContain('Terapia');
    expect(prompt).not.toContain('Tajny projekt');
    expect(prompt).toContain('Bieganie 3x w tygodniu');
    expect(s.privateGoals).toEqual({ count: 1, avgPercent: 100 });
    expect(s.goals).toEqual([
      { label: 'cel jednorazowy', type: 'ONE_TIME', percent: 30 },
      { label: 'cel jednorazowy nr 2', type: 'ONE_TIME', percent: 0 },
      { title: 'Bieganie 3x w tygodniu', type: 'RECURRING', percent: 66 },
    ]);
    expect(s.weeklyTitles).toEqual(['Maszyna']);
    expect(privateStringsOf(m)).toEqual(['Terapia u psychologa', 'Tajny projekt Zeta', 'Drugi tajny projekt']);
  });

  it('applies screen-time visibility', () => {
    const priv = toShareableMember(member({ userId: 'u', screenTimeVisibility: 'PRIVATE' }));
    expect(priv.screenTime).toEqual({ shared: false, dataStatus: 'COMPLETE' });
    const totals = toShareableMember(member({ userId: 'u', screenTimeVisibility: 'TOTALS_ONLY' }));
    expect(totals.screenTime).not.toHaveProperty('apps');
    const perApp = toShareableMember(member({ userId: 'u', screenTimeVisibility: 'PER_APP' }));
    expect(perApp.screenTime).toMatchObject({ shared: true, apps: [{ label: 'Instagram', minutes: 120 }] });
  });

  it('incomplete screen-time data is not shared as numbers (missing ≠ 0)', () => {
    const s = toShareableMember(member({ userId: 'u', screenTimeVisibility: 'PER_APP', screen: { status: 'PARTIAL' } as never }));
    expect(s.screenTime).toEqual({ shared: true, dataStatus: 'PARTIAL', distractionMinutes: null, prevDistractionMinutes: null, nightMinutes: null });
  });
});

describe('goalWeekPercent', () => {
  const week = weekRange('2026-11-30', 'Europe/Warsaw');
  const day = (d: string, achieved: number, target: number) => ({ periodStart: new Date(`${d}T00:00:00Z`), achieved, target });

  it('screen-time limit = share of days within the limit (exceeding is not progress)', () => {
    const g = { id: 'g', type: 'SCREEN_TIME_LIMIT', completedAt: null, checkpoints: [], cycles: [day('2026-11-30', 140, 60), day('2026-12-01', 50, 60), day('2026-12-02', 61, 60), day('2026-12-03', 30, 60)] };
    expect(goalWeekPercent(g, week)).toBe(50);
  });

  it('other cyclic goals = average fulfilment of the target', () => {
    const g = { id: 'g', type: 'QUANTITATIVE', completedAt: null, checkpoints: [], cycles: [day('2026-11-30', 15, 20)] };
    expect(goalWeekPercent(g, week)).toBe(75);
  });
});
