import { WEEKLY_TITLE_LABELS, type WeeklyTitleCode } from '../shared';
import type { MemberWeekStats, ShareableMember } from './report-types';

const avg = (xs: number[]): number | null => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/**
 * Privacy filter (spec §15, §17, §21). Only fields the member shares with the group survive:
 * - FULL goals → title + percent; PERCENT_ONLY → anonymous label + percent; PRIVATE → aggregate only.
 * - screen time per ScreenTimeVisibility; data status (complete/partial/missing) is always shared, details never.
 * - incomplete screen-time data → minutes are NOT shared as comparable numbers (missing ≠ 0, never cheating).
 */
export function toShareableMember(m: MemberWeekStats, titles: WeeklyTitleCode[] = []): ShareableMember {
  let n = 0;
  const goals: ShareableMember['goals'] = [];
  const privatePercents: number[] = [];
  let privateCount = 0;
  for (const g of m.goals) {
    if (g.visibility === 'FULL') goals.push({ title: g.title, percent: g.weekPercent });
    else if (g.visibility === 'PERCENT_ONLY') goals.push({ label: `Cel ${String.fromCharCode(65 + (n++ % 26))}`, percent: g.weekPercent });
    else {
      privateCount++;
      if (g.weekPercent !== null) privatePercents.push(g.weekPercent);
    }
  }

  let screenTime: ShareableMember['screenTime'];
  if (m.screenTimeVisibility === 'PRIVATE') screenTime = { shared: false, dataStatus: m.screen.status };
  else {
    const complete = m.screen.status === 'COMPLETE';
    screenTime = {
      shared: true,
      dataStatus: m.screen.status,
      distractionMinutes: complete ? m.screen.distractionMinutes : null,
      prevDistractionMinutes: complete && m.screen.prevStatus === 'COMPLETE' ? m.screen.prevDistractionMinutes : null,
      nightMinutes: complete ? m.screen.nightMinutes : null,
      ...(m.screenTimeVisibility === 'PER_APP' && complete ? { apps: m.screen.apps.slice(0, 5) } : {}),
    };
  }

  return {
    userId: m.userId,
    username: m.username,
    maxRoastLevel: m.roastLevel,
    level: m.level,
    globalStreak: m.globalStreak,
    xpThisWeek: m.xpThisWeek,
    completionPercent: m.completionPercent,
    prevCompletionPercent: m.prevCompletionPercent,
    activityCount: m.activityCount,
    goals,
    privateGoals: privateCount ? { count: privateCount, avgPercent: avg(privatePercents) } : null,
    screenTime,
    dontBelieveReactions: m.dontBelieveCount,
    weeklyTitles: titles.map((t) => WEEKLY_TITLE_LABELS[t]),
  };
}

/** Strings that must never appear in a group report (titles of non-FULL goals). */
export function privateStringsOf(m: MemberWeekStats): string[] {
  return m.goals.filter((g) => g.visibility !== 'FULL').map((g) => g.title.trim()).filter((t) => t.length >= 4);
}
