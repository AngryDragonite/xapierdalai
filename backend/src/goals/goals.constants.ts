/** All provisional business limits of the goals domain. Each one is undecided in the spec. */

/** TODO(spec §6): max number of active goals undecided. */
export const PROVISIONAL_MAX_ACTIVE_GOALS = 30;
/** TODO(spec §6): max checkpoints per goal undecided (also limits "rozdrabnianie", spec §12/§19.1). */
export const PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL = 30;
/** TODO(spec §19.4): anomaly rules – client clock farther than this from server time is flagged (op still accepted). */
export const PROVISIONAL_CLIENT_CLOCK_SKEW_ANOMALY_MS = 10 * 60_000;
/** TODO(spec §19.1): generic upper bound of a single manual progress value (any unit). Larger → rejected + anomaly. */
export const PROVISIONAL_MAX_VALUE_PER_OP = 100_000;
/** TODO(spec §5.1): how far ahead deadlines are shown on the dashboard / count into today's plan. */
export const PROVISIONAL_UPCOMING_DEADLINE_DAYS = 7;
/** TODO(spec §13): how far ahead rest days can be planned. Past rest days cannot be added/removed (anti-cheat). */
export const PROVISIONAL_REST_DAY_MAX_AHEAD_DAYS = 90;
/** TODO(spec §6): max length of a goal's history response. */
export const PROVISIONAL_HISTORY_LIMIT = 500;

/** Units recognised as time → hard physical per-day cap (impossible values, spec §19.4). Not a business rule. */
export const DAILY_UNIT_CAPS: Record<string, number> = {
  minutes: 1440,
  minute: 1440,
  min: 1440,
  minuty: 1440,
  hours: 24,
  hour: 24,
  h: 24,
  godziny: 24,
};
