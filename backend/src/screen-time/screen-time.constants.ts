/** TODO(spec §10/§19.3): backfill window undecided – uploads older than this are rejected. */
export const PROVISIONAL_MAX_UPLOAD_AGE_DAYS = 30;
/** TODO(spec §19.4): tolerance for timing differences between OS counters (per-app, hourly sums). */
export const PROVISIONAL_SCREEN_TIME_TOLERANCE_MS = 5 * 60_000;
/** TODO(spec §19.4): device clock farther than this from server time → CLOCK_SKEW anomaly (upload still accepted). */
export const PROVISIONAL_CLOCK_SKEW_ANOMALY_MS = 10 * 60_000;
/** TODO(spec §10): max number of monitored apps. */
export const PROVISIONAL_MAX_MONITORED_APPS = 50;
/** max apps in a single upload (sanity) */
export const MAX_APPS_PER_UPLOAD = 300;
