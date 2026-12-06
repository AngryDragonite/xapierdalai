/**
 * Social module configuration. EVERY value here is PROVISIONAL – business rules are open in the spec.
 * Listed in docs/todo/backend-social.md. Do not present these as final decisions.
 */

/** TODO(spec §15): max number of groups a user can be an active member of – undecided. */
export const PROVISIONAL_MAX_GROUPS_PER_USER = 10;

/** TODO(spec §15): max active members per group – undecided. */
export const PROVISIONAL_MAX_GROUP_MEMBERS = 20;

/** TODO(spec §15): max group name length – undecided. */
export const PROVISIONAL_MAX_GROUP_NAME_LENGTH = 50;

/** TODO(spec §15): taunt limits undecided. Window is a rolling 24h (not calendar day) – provisional. */
export const PROVISIONAL_MAX_TAUNTS_PER_SENDER_PER_DAY = 20;
export const PROVISIONAL_MAX_TAUNTS_PER_PAIR_PER_DAY = 3;
export const PROVISIONAL_TAUNT_WINDOW_MS = 24 * 60 * 60 * 1000;

/** TODO(spec §15): invite code length / alphabet (no 0/O/1/I/L ambiguity). */
export const PROVISIONAL_INVITE_CODE_LENGTH = 8;
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** TODO(spec §15 admins): owner leaving → ownership goes to the oldest active member; empty group → deleted. */
export const PROVISIONAL_TRANSFER_OWNERSHIP_TO_OLDEST_MEMBER = true;
export const PROVISIONAL_DELETE_EMPTY_GROUPS = true;

/** TODO(spec §18): how long a weekly title is shown next to the name (by WeeklyTitle.createdAt). */
export const PROVISIONAL_WEEKLY_TITLE_DISPLAY_MS = 7 * 24 * 60 * 60 * 1000;

/** Feed paging. */
export const FEED_PAGE_SIZE = 30;
export const FEED_MAX_PAGE_SIZE = 100;

/** TODO(spec §19.5): DONT_BELIEVE reaction sends a taunt-like push (counts against taunt limits). */
export const PROVISIONAL_DONT_BELIEVE_SENDS_PUSH = true;

/** Max length of AI taunt text accepted from AiService before falling back to a template. */
export const AI_TAUNT_MAX_LENGTH = 280;
/** TODO(spec §15): template used when AI generation fails / returns null. */
export const PROVISIONAL_AI_TAUNT_FALLBACK_TEMPLATE = 'GOAL_WONT_DO_ITSELF';

/** TODO(spec §21): max report reason length; moderation workflow undecided. */
export const MAX_REPORT_REASON_LENGTH = 1000;

// ───────────── Rankings (spec §16)

/** TODO(spec §16): ranking period boundary timezone – provisional: Group.timezone (defaults to owner's tz). */
export const PROVISIONAL_RANKING_USE_GROUP_TIMEZONE = true;

/**
 * TODO(spec §16): mid-week join/leave. Provisional: a member is included if their membership interval
 * overlaps the period at all; their own data for the WHOLE period counts (data is per-user, not per-group).
 */
export const PROVISIONAL_INCLUDE_PARTIAL_PERIOD_MEMBERS = true;

/**
 * TODO(spec §16): minimum screen-time completeness. Provisional: EVERY evaluated day (past days of the period;
 * today is skipped while the week is running) must be COMPLETE – otherwise INCOMPLETE_DATA (never ranked).
 */
export const PROVISIONAL_MIN_SCREEN_TIME_COMPLETE_DAY_RATIO = 1.0;

/** TODO(spec §16/§6): private goals count in COMPLETION ranking as numbers only (never named). */
export const PROVISIONAL_INCLUDE_PRIVATE_GOALS_IN_RANKINGS = true;

/** TODO(spec §16): IMPROVEMENT basis. Provisional: completion-% points vs previous week. */
export const PROVISIONAL_IMPROVEMENT_BASIS = 'COMPLETION' as const;

/** TODO(spec §16): tie-breaking. Provisional: equal score → shared position (1,1,3 "competition" ranking). */
export const PROVISIONAL_TIES_SHARE_POSITION = true;

/** TODO(spec §12/§16): XP ranking uses raw XP from XpLedgerEntry – "XP vs ranking points" undecided. */
export const PROVISIONAL_XP_RANKING_USES_RAW_XP = true;

/** TODO(spec §16): STREAK ranking uses the CURRENT global streak (not period-bound). */
export const PROVISIONAL_STREAK_RANKING_USES_CURRENT_GLOBAL = true;

/** Fallback group timezone. */
export const DEFAULT_TIMEZONE = 'Europe/Warsaw';
