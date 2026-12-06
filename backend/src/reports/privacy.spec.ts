import { privateStringsOf, toShareableMember } from './privacy';
import { buildReportSystemPrompt, buildReportUserPrompt } from './report-prompt';
import { member } from './report-fixtures.helper-spec';

describe('report privacy filter', () => {
  const m = member({
    userId: 'u1',
    goals: [
      { title: 'Terapia u psychologa', visibility: 'PRIVATE', weekPercent: 100 },
      { title: 'Tajny projekt Zeta', visibility: 'PERCENT_ONLY', weekPercent: 30 },
      { title: 'Bieganie 3x w tygodniu', visibility: 'FULL', weekPercent: 66 },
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
    expect(s.goals).toEqual([{ label: 'Cel A', percent: 30 }, { title: 'Bieganie 3x w tygodniu', percent: 66 }]);
    expect(s.weeklyTitles).toEqual(['Maszyna']);
    expect(privateStringsOf(m)).toEqual(['Terapia u psychologa', 'Tajny projekt Zeta']);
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
