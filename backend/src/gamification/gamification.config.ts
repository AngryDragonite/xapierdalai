/**
 * Gamification configuration – SINGLE place for every provisional business number.
 *
 * Nothing in this file is a final business decision. Every value marked PROVISIONAL is a placeholder
 * required by spec §3 ("jawnie oznaczona tymczasowa konfigurowalna wartość") and is listed in
 * docs/todo/backend-gamification.md. Change values here only – the code reads them from this file.
 */

// ───────────────────────── XP (spec §12, §19.2)

export type XpSource =
  | 'CHECKPOINT'
  | 'VALUE_PROGRESS'
  | 'CYCLE_COMPLETED'
  | 'GOAL_COMPLETED'
  | 'LONG_TERM_GOAL_BONUS'
  | 'STREAK_BONUS';

export interface XpRule {
  amount: number;
  /** counts against (and is limited by) the global daily XP cap */
  dailyCapped: boolean;
  /** counts against (and is limited by) the per-goal daily cap (anti goal-splitting) */
  perGoalCapped: boolean;
}

/** TODO(spec §12): XP algorithm undecided – provisional flat amounts per event type. */
export const PROVISIONAL_XP_RULES: Record<XpSource, XpRule> = {
  CHECKPOINT: { amount: 10, dailyCapped: true, perGoalCapped: true },
  /** flat per VALUE_ADDED entry (not proportional to the value – avoids "add 1 page 100×" being worth more than 100 pages) */
  VALUE_PROGRESS: { amount: 5, dailyCapped: true, perGoalCapped: true },
  CYCLE_COMPLETED: { amount: 25, dailyCapped: true, perGoalCapped: true },
  GOAL_COMPLETED: { amount: 50, dailyCapped: true, perGoalCapped: false },
  /** only for goals older than PROVISIONAL_LONG_TERM_GOAL_MIN_DAYS – cannot be farmed quickly, so exempt from caps */
  LONG_TERM_GOAL_BONUS: { amount: 100, dailyCapped: false, perGoalCapped: false },
  STREAK_BONUS: { amount: 0 /* computed, see PROVISIONAL_STREAK_BONUS */, dailyCapped: true, perGoalCapped: true },
};

/** TODO(spec §12): daily XP limit undecided. Computed per user-local day (UserSettings.timezone). */
export const PROVISIONAL_DAILY_XP_CAP = 300;

/** TODO(spec §12/§19.1): anti goal-splitting limit – max XP one goal can produce per local day. */
export const PROVISIONAL_PER_GOAL_DAILY_XP_CAP = 100;

/** TODO(spec §12): what is a "long-term goal"? Provisional: goal completed ≥ N days after creation. */
export const PROVISIONAL_LONG_TERM_GOAL_MIN_DAYS = 30;

/**
 * TODO(spec §12): streak bonus undecided. Provisional: when a goal cycle completes and extends a
 * per-goal streak to N periods, bonus = min(N - 1, maxSteps) × perPeriod (first period gives nothing).
 */
export const PROVISIONAL_STREAK_BONUS = { perPeriod: 5, maxSteps: 10 } as const;

/**
 * TODO(spec §12 "korekta po cofnięciu"): XP correction after undo is undecided.
 * Provisional behaviour when true: CHECKPOINT_UNDONE / GOAL_UNCOMPLETED reverse the XP that the reverted
 * progress entry earned with a negative ledger entry (dedupeKey `revert:<revertsEntryId>`).
 * Because the original award key (`checkpoint:<id>` / `goal-completed:<id>`) is never re-usable,
 * undo → redo nets 0 XP for that checkpoint/goal (no farming, but also no re-award).
 * When false: undo keeps the XP (redo still gives nothing).
 */
export const PROVISIONAL_REVERT_XP_ON_UNDO = true;

/**
 * TODO(spec §12/§14 "zachowanie poziomów"): can a level go down after XP is reverted?
 * Provisional: no – level is monotonic (highest reached), so LEVEL_UP events cannot be farmed by undo/redo.
 */
export const PROVISIONAL_LEVEL_NEVER_DECREASES = true;

// ───────────────────────── Levels & ranks (spec §12)

/** TODO(spec §12): max level undecided. */
export const PROVISIONAL_MAX_LEVEL = 100;

/**
 * TODO(spec §12): level thresholds undecided. Provisional linear-growth curve:
 * XP needed to go from level L to L+1 = base + step × (L − 1). Level 100 ≈ 131k XP total.
 */
export const PROVISIONAL_LEVEL_CURVE = { base: 100, step: 25 } as const;

/** TODO(spec §12): rank names/levels – spec examples used verbatim. Sorted ascending by minLevel. */
export const PROVISIONAL_RANKS: { minLevel: number; name: string }[] = [
  { minLevel: 1, name: 'Profesjonalny odkładacz' },
  { minLevel: 5, name: 'Minister Wymówek' },
  { minLevel: 10, name: 'W końcu coś robisz' },
  { minLevel: 20, name: 'Człowiek czynu' },
  { minLevel: 30, name: 'Maszyna' },
  { minLevel: 50, name: 'Nie do zatrzymania' },
  { minLevel: 75, name: 'Legenda' },
  { minLevel: 100, name: 'Zasłużony szacunek' },
];

// ───────────────────────── Legendary praise (spec §14)

/** TODO(spec §14): unlock condition (level / time / other) undecided. Provisional: reaching this level. */
export const PROVISIONAL_LEGENDARY_PRAISE_LEVEL = PROVISIONAL_MAX_LEVEL;

// ───────────────────────── Streaks (spec §13)

/**
 * TODO(spec §13): global streak definition + minimum % undecided. Provisional: a local day counts when
 * ≥ this % of that day's planned items (active DAY-recurring goals not resting that day) have a completed
 * cycle. Days without planned items count if the user logged any progress, otherwise they are neutral
 * (neither extend nor break). Whole-day rest days are skipped.
 */
export const PROVISIONAL_GLOBAL_STREAK_MIN_DAY_PLAN_PERCENT = 70;

/** TODO(spec §13): local hour (0–23) at which "streak at risk" is evaluated. */
export const PROVISIONAL_STREAK_AT_RISK_HOUR = 20;

/** Local hour at which the previous day is finalised (lost streak detection). 0 = right after local midnight. */
export const STREAK_DAY_CLOSE_HOUR = 0;

/** TODO(spec §13/§15): announce STREAK_RECORD only once per run and only from this length. */
export const PROVISIONAL_STREAK_RECORD_MIN = 3;

/** How far back gap days are evaluated when catching up (e.g. after cron downtime). Beyond → treated as broken. */
export const STREAK_MAX_GAP_LOOKBACK_DAYS = 31;

/** Max entries kept in Streak.history. */
export const STREAK_HISTORY_MAX = 50;

// ───────────────────────── Anti-cheat (spec §19.4) – detection only, never punishes

/** TODO(spec §19): anomaly rules undecided – provisional thresholds. */
export const PROVISIONAL_ANOMALY = {
  /** goals created AND deleted within window → MASS_CREATE_DELETE */
  massCreateDelete: { windowHours: 24, minCreated: 20, minDeleted: 10 },
  /** same checkpoint toggled (done/undone) this many times within window → REPEATED_TOGGLE */
  repeatedToggle: { windowHours: 24, minOps: 6 },
  /** identical VALUE_ADDED values on one goal within window → REPEATED_IDENTICAL_OPS */
  repeatedIdentical: { windowMinutes: 10, minOps: 5 },
  /** single progress value above this → IMPOSSIBLE_VALUE */
  maxSingleValue: 100_000,
  /** minutes logged per goal per local day above this → IMPOSSIBLE_VALUE (time units) */
  maxMinutesPerDay: 24 * 60,
  /** |clientTimestamp − server time| above this → CLIENT_CLOCK_SKEW */
  maxClockSkewMinutes: 60,
  /** don't write the same anomaly type for the same user more often than this */
  dedupeWindowHours: 24,
} as const;

/** units treated as minutes for impossible-time detection */
export const TIME_UNITS = ['min', 'mins', 'minute', 'minutes', 'minuty', 'minut'];
