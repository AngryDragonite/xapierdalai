import type { Personality, RoastLevel, ScreenTimeVisibility, Visibility } from '../shared';

export type DataStatus = 'COMPLETE' | 'PARTIAL' | 'MISSING';

/** Full per-member weekly stats – INTERNAL, may contain private data. Never sent to the model as-is. */
export interface MemberWeekStats {
  userId: string;
  username: string;
  personality: Personality;
  roastLevel: RoastLevel;
  optIn: boolean;
  screenTimeVisibility: ScreenTimeVisibility;
  level: number;
  globalStreak: number;
  xpThisWeek: number;
  goals: { title: string; visibility: Visibility; weekPercent: number | null }[];
  /** average over ALL goals (incl. private) – 0..100 */
  completionPercent: number | null;
  prevCompletionPercent: number | null;
  activityCount: number;
  postponedCount: number;
  screen: {
    status: DataStatus;
    prevStatus: DataStatus;
    completeDays: number;
    distractionMinutes: number;
    totalMinutes: number;
    socialMinutes: number;
    metaMinutes: number;
    nightMinutes: number;
    prevDistractionMinutes: number | null;
    apps: { label: string; minutes: number }[];
  };
  dontBelieveCount: number;
}

/** What may go into the group report prompt for one member. */
export interface ShareableMember {
  userId: string;
  username: string;
  maxRoastLevel: RoastLevel;
  level: number;
  globalStreak: number;
  xpThisWeek: number;
  completionPercent: number | null;
  prevCompletionPercent: number | null;
  activityCount: number;
  goals: { title?: string; label?: string; percent: number | null }[];
  privateGoals: { count: number; avgPercent: number | null } | null;
  screenTime:
    | { shared: false; dataStatus: DataStatus }
    | {
        shared: true;
        dataStatus: DataStatus;
        distractionMinutes: number | null;
        prevDistractionMinutes: number | null;
        nightMinutes: number | null;
        apps?: { label: string; minutes: number }[];
      };
  dontBelieveReactions: number;
  weeklyTitles: string[];
}

export interface ReportContent {
  intro: string;
  sections: { userId: string; heading: string; body: string }[];
  summary: string;
}
