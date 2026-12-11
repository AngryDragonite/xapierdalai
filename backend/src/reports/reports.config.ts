/** Provisional weekly-report rules (owner: backend-ai). See docs/todo/backend-ai.md. */

/** TODO(spec §17): day/hour undecided – proposal: Sunday 20:00 in the group's timezone. */
export const PROVISIONAL_REPORT_WEEKDAY = 0; // Sunday
export const PROVISIONAL_REPORT_MINUTE = 20 * 60;
/** If the server missed the moment, still generate within this many hours after it. */
export const PROVISIONAL_REPORT_CATCHUP_HOURS = 24;
/** Cron tick: checks due groups and retries FAILED reports. */
export const REPORT_CRON = '0 */10 * * * *';
/** TODO(spec §17): retry policy. */
export const PROVISIONAL_REPORT_MAX_ATTEMPTS = 3;
export const PROVISIONAL_REPORT_LOCK_MINUTES = 15;
/** How many previous report summaries are passed for recurring jokes. TODO(spec §17): "pamięć żartów". */
export const PROVISIONAL_PREVIOUS_REPORTS_IN_PROMPT = 3;

/** Screen-time data considered complete enough for comparisons/titles. TODO(spec §16/§18). */
export const PROVISIONAL_MIN_COMPLETE_DAYS = 5;

/** TODO(spec §15/§17): allowed report reactions. */
export const PROVISIONAL_REPORT_REACTIONS = ['💀', '😂', '🔥', '🤡', '👏', '🫡'];

/** TODO(spec §18): title thresholds. */
export const PROVISIONAL_TITLE_RULES = {
  /** comparative titles need at least this many eligible members */
  minCandidates: 2,
  brainrotMinMinutes: 60,
  scrollCeoMinMinutes: 120,
  metaMinMinutes: 60,
  nightMinMinutes: 30,
  excuseMinPostponed: 1,
  empireFallMinDropPts: 15,
  redemptionMinGainPts: 15,
  machineMinPercent: 80,
  /** weekly distraction minutes at most (≈1 h a day) */
  digitalMonkMaxMinutes: 420,
};

/** Packages counted as "social media" for BRAINROT_KING / META_EMPLOYEE. TODO(spec §10/§18). */
export const SOCIAL_MEDIA_PACKAGES = new Set([
  'com.instagram.android',
  'com.facebook.katana',
  'com.zhiliaoapp.musically',
  'com.reddit.frontpage',
  'com.snapchat.android',
  'com.twitter.android',
]);
export const META_PACKAGES = new Set(['com.instagram.android', 'com.facebook.katana']);

export const REPORT_PUSH_TITLE = 'XapierdalAI';
export const REPORT_PUSH_BODY = 'Cotygodniowy raport kompromitacji jest już dostępny. 💀';
