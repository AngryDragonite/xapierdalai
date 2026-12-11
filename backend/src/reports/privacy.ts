import { WEEKLY_TITLE_LABELS, type GoalType, type WeeklyTitleCode } from '../shared';
import type { MemberWeekStats, ShareableMember } from './report-types';

/** Anonymous goal labels by type (PERCENT_ONLY hides the title). TODO(spec §17): final wording. */
export const GOAL_TYPE_LABELS: Record<GoalType, string> = {
  ONE_TIME: 'cel jednorazowy',
  RECURRING: 'cel cykliczny',
  QUANTITATIVE: 'cel ilościowy',
  TIME_BASED: 'cel czasowy',
  SCREEN_TIME_LIMIT: 'limit czasu ekranu',
};

const avg = (xs: number[]): number | null => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/**
 * Privacy filter (spec §15, §17, §21). Only fields the member shares with the group survive:
 * - FULL goals → title + percent; PERCENT_ONLY → anonymous label by goal type (e.g. "cel cykliczny") + percent; PRIVATE → aggregate only.
 * - screen time per ScreenTimeVisibility; data status (complete/partial/missing) is always shared, details never.
 * - incomplete screen-time data → minutes are NOT shared as comparable numbers (missing ≠ 0, never cheating).
 */
export function toShareableMember(m: MemberWeekStats, titles: WeeklyTitleCode[] = []): ShareableMember {
  const typeCount = new Map<GoalType, number>();
  const goals: ShareableMember['goals'] = [];
  const privatePercents: number[] = [];
  let privateCount = 0;
  for (const g of m.goals) {
    if (g.visibility === 'FULL') goals.push({ title: g.title, type: g.type, percent: g.weekPercent });
    else if (g.visibility === 'PERCENT_ONLY') {
      const n = (typeCount.get(g.type) ?? 0) + 1;
      typeCount.set(g.type, n);
      goals.push({ label: n === 1 ? GOAL_TYPE_LABELS[g.type] : `${GOAL_TYPE_LABELS[g.type]} nr ${n}`, type: g.type, percent: g.weekPercent });
    } else {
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
    gender: m.gender,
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
