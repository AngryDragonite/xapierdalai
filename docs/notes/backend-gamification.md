# backend-gamification – notes

## Implemented (`backend/src/gamification/`)
- `gamification.service.ts` – contract kept (onEvent, getProfileStats, getGoalStreak, flagAnomaly, rankForLevel,
  isLegendaryUnlocked) + getLegendary, getXpHistory, unlockLegendary, applyLedger. `onEvent` never throws.
- XP ledger: deterministic dedupeKeys (`checkpoint:<cid>@goal:<gid>`, `value:<entryId>@goal:…`, `cycle:<cycleId>@goal:…`,
  `streak-bonus:<cycleId>@goal:…`, `goal-completed:<gid>@goal:…`, `long-term:<gid>@goal:…`, `revert:<entryId>`).
  One interactive tx: upsert UserStats, `SELECT … FOR UPDATE` lock, dedupe check, daily + per-goal cap (user tz dayKey),
  ledger inserts, xp/level update. P2002 → no award. Capped awards are recorded (possibly 0) so the source is consumed.
- Undo: provisional revert (negative entry) behind `PROVISIONAL_REVERT_XP_ON_UNDO`; level is monotonic.
- Levels/ranks (`levels.ts`), level-up → RewardsDto + `ActivityService.publish('LEVEL_UP')` + `onUserEvent('LEVEL_UP')`.
- Streaks (`streak.service.ts`, pure logic in `streak.logic.ts`): per goal by goal period (DAY/ISO week/month, via
  completed cycles), rest days (RestDay + restWeekdays) skipped for DAY goals, global streak (provisional),
  longest + history JSON `[{start,end,length,open?,recordAnnounced?}]`, STREAK_RECORD / STREAK_LOST activity +
  STREAK_LOST / STREAK_AT_RISK notifications.
- Hourly cron (`gamification.scheduler.ts`): per distinct timezone – at local 00:xx closes yesterday (lost streaks,
  catch-up, "report survived" achievement); at 20:xx at-risk check.
- Achievements (`achievements.catalogue.ts`, `achievements.service.ts`) – idempotent via PK, publish('ACHIEVEMENT').
  `RewardsDto.achievementsUnlocked` contains achievement **codes** (titles via GET /gamification/achievements).
- Legendary praise: conditional `updateMany where legendaryPraiseAt = null` → once per account; texts in server-only
  `legendary-praise.texts.ts`; GET /gamification/legendary → 404 `LEGENDARY_LOCKED` while locked.
- Anti-cheat (`anti-cheat.service.ts`): detection only, AnomalyFlag rows, deduped 24h per type+subject.
- Controller: GET /gamification/achievements | legendary | streaks | xp-history?limit= (1–200, default 50).
  `xp-history.reason` = XpSource code (`CHECKPOINT`, `VALUE_PROGRESS`, `CYCLE_COMPLETED`, `GOAL_COMPLETED`,
  `LONG_TERM_GOAL_BONUS`, `STREAK_BONUS`, `REVERT`) – mobile maps to text.
- LONG_GOAL_DONE activity is published by gamification on the first completion of a long-term goal.

## Provisional
Everything in `gamification.config.ts` – see docs/todo/backend-gamification.md.

## Test
`cd backend && npx jest src/gamification` (25 tests, in-memory Prisma fake `fake-prisma.mock-spec.ts`).
Typecheck: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep src/gamification` → clean.

## Known gaps
- No CYCLE_UNCOMPLETED event → cycle XP / streak not reverted when a cycle becomes incomplete again.
- Global streak only counts DAY-recurring goals as "planned"; one-time/quantitative goals only as activity.
- Day already counted for the global streak is not uncounted if the user undoes progress the same day.
- Weeks/months consisting only of rest days are not skipped for WEEK/MONTH streaks.
- Not verified against real Postgres (raw `FOR UPDATE`, JSON-path filter in anomaly dedupe).
- Jest + ESM `@nestjs/schedule`: see docs/requests/backend-gamification.md.
