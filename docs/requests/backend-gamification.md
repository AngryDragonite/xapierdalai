# Requests from backend-gamification

## Schema (optional, nice-to-have)
`XpLedgerEntry`: add `goalId String?` + `@@index([userId, dayKey, goalId])`.
Today the goal is encoded as a `@goal:<goalId>` suffix of `dedupeKey` and the per-goal daily cap filters with
`endsWith` in memory. Works, but a column would be cleaner. No migration needed for correctness.

## Jest config (backend/package.json – integrator)
`@nestjs/schedule` 12 is ESM-only; jest (CJS) cannot load it → any spec that transitively imports a file using
`@Cron` (e.g. notifications.service.ts, social/activity.service.ts) fails with "Must use import to load ES Module".
Gamification specs work around it with `jest.mock(...)`. Suggest adding to the jest config:
`"transformIgnorePatterns": ["node_modules/(?!@nestjs/schedule)"]` + `"transform": {"^.+\\.(t|j)s$": ["ts-jest", {"tsconfig": {"allowJs": true}}]}`,
or running jest on Node ≥ 24.9 / with `--experimental-require-module`. Runtime (Node 20.20, require(esm) unflagged) is fine.

## backend-core (GoalsService) – event expectations
- Emit `CYCLE_COMPLETED` for every completed cycle, **including DAY cycles** (global + per-goal streaks and
  cycle XP depend on it). Replays are safe.
- Emit `GOAL_CREATED` / `GOAL_DELETED` (only used for churn anomaly detection, no XP).
- `revertsEntryId` must be the id of the progress entry being undone (XP revert looks up ledger by it).
- Checkpoint.xpGained is NOT written by gamification (core-owned table); the ledger dedupeKey
  `checkpoint:<id>@goal:<goalId>` is the source of truth. Core may drop or ignore that column.
