import type { Visibility } from '../shared';

/**
 * ONE place for every provisional (undecided) value owned by mobile-core.
 * Each constant is listed in docs/todo/mobile-core.md. Do NOT treat these as final business rules.
 */

// TODO(spec §11): max attempts / max duration / number of dodges / analysis length are undecided.
export const PROVISIONAL_ANTI_CHEAT_LIMITS = {
  /** how many times the running-away button dodges before it lets you click */
  runawayMoves: 4,
  /** how many fake "it doesn't work" replies before the button concedes */
  brokenSteps: 3,
  /** interrogation questions (random in [min, max]) */
  questionsMin: 2,
  questionsMax: 3,
  /** fake credibility analysis duration */
  credibilityMs: 2200,
  /** hard cap on taps/answers inside one gate – afterwards confirm is unlocked */
  maxAttempts: 8,
  /** hard cap on total gate duration – afterwards confirm is unlocked */
  maxDurationMs: 20_000,
};

// TODO(spec §6/§15): default visibility of a new goal is undecided (no user setting exists yet).
export const PROVISIONAL_DEFAULT_GOAL_VISIBILITY: Visibility = 'PRIVATE';

// TODO(spec §9): UI range for daily notification budget; backend validates the real limit.
export const PROVISIONAL_NOTIFICATION_BUDGET_RANGE = { min: 0, max: 10 };

// TODO(spec §23): how often the offline outbox is retried while the app is open.
export const PROVISIONAL_OUTBOX_RETRY_MS = 30_000;

// TODO(spec §5.2): how far ahead single rest days can be managed in goal detail.
export const PROVISIONAL_REST_DAYS_WINDOW_DAYS = 14;

// TODO(spec §5.6): number of XP history rows shown on profile.
export const PROVISIONAL_XP_HISTORY_LIMIT = 30;

// TODO(spec §4): user avatar set – final avatars/visual identity undecided (emoji placeholders).
export const PROVISIONAL_USER_AVATARS = ['🦥', '🐸', '🦝', '🐢', '🦊', '🐙', '🥔', '🧠', '🔥', '💀', '🤡', '😎'];

// TODO(spec §6): unit suggestions in goal editor – list of units is undecided, free text allowed.
export const PROVISIONAL_UNIT_SUGGESTIONS = ['stron', 'km', 'zadań', 'minut', 'razy'];

// TODO(spec §10): whether a newly selected app counts as distraction by default is undecided
// (spec: do not assume e.g. YouTube = procrastination). The user can flip it per app.
export const PROVISIONAL_DEFAULT_COUNTS_AS_DISTRACTION = true;
