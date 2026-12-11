/** Test helpers (used only by *.spec.ts). */
import type { MemberWeekStats } from './report-types';

export function member(over: Partial<MemberWeekStats> & { userId: string }): MemberWeekStats {
  return {
    username: over.userId,
    personality: 'TRAINER',
    roastLevel: 3,
    gender: null,
    optIn: true,
    screenTimeVisibility: 'TOTALS_ONLY',
    level: 4,
    globalStreak: 2,
    xpThisWeek: 120,
    goals: [],
    completionPercent: 50,
    prevCompletionPercent: 40,
    activityCount: 6,
    postponedCount: 0,
    dontBelieveCount: 0,
    ...over,
    screen: {
      status: 'COMPLETE',
      prevStatus: 'COMPLETE',
      completeDays: 7,
      distractionMinutes: 300,
      totalMinutes: 400,
      socialMinutes: 250,
      metaMinutes: 120,
      nightMinutes: 45,
      prevDistractionMinutes: 280,
      apps: [{ label: 'Instagram', minutes: 120 }],
      ...(over.screen ?? {}),
    },
  };
}
