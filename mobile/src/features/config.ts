/**
 * Provisional, clearly-named config of the mobile-features area (AGENTS.md rule 4).
 * Every value here is a placeholder for an undecided business rule – see docs/todo/mobile-features.md.
 */

/** TODO(spec §10, §19.3): how many past days to backfill when the OS still has data. */
export const PROVISIONAL_BACKFILL_DAYS = 6;

/** TODO(spec §10): OS usage-event retention assumed by the completeness heuristic (days). */
export const PROVISIONAL_OS_EVENT_RETENTION_DAYS = 6;

/** TODO(spec §10 "agregacja sesji"): foreground intervals closer than this = one launch/session. */
export const PROVISIONAL_SESSION_GAP_MS = 30_000;

/** TODO(spec §10 "interwały"): min. pause between automatic (app start/foreground/tab focus) syncs. */
export const PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS = 60_000;

/** TODO(spec §10 "interwały"): periodic sync while the app is open and in the foreground. */
export const PROVISIONAL_FOREGROUND_SYNC_INTERVAL_MS = 5 * 60_000;

/** TODO(spec §10 "interwały"): Android WorkManager period for background sync (OS minimum is 15). */
export const PROVISIONAL_BACKGROUND_SYNC_INTERVAL_MIN = 30;

/** TODO(spec §17): emoji set for weekly report reactions ("forma reakcji" undecided). */
export const PROVISIONAL_REPORT_REACTION_EMOJIS = ['💀', '😂', '🔥', '🤡', '👏'];

/** TODO(spec §16): ranking types order / default tab. */
export const PROVISIONAL_DEFAULT_RANKING = 'COMPLETION' as const;

/** TODO(spec §17 "szablony grafik"): share-card size (px, captured by view-shot). */
export const PROVISIONAL_SHARE_CARD = { width: 1080 / 3, height: 1350 / 3, background: '#111018', accent: '#ff4d6d' };
