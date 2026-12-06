# backend-core – provisional values / undecided rules

| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §4 | Other login methods (Google/Apple/…) | email+password only | `auth/auth.constants.ts` |
| §4/§21 | Session lifetime | refresh token 30 days (`PROVISIONAL_REFRESH_TOKEN_TTL_DAYS`), access 15 min | `auth/auth.constants.ts` |
| §21 | Password policy | min 8 chars (`PROVISIONAL_MIN_PASSWORD_LENGTH`) | `auth/auth.constants.ts` |
| §4 | Username rules | `^[a-zA-Z0-9_.]{3,24}$` | `users/users.constants.ts` |
| §4 | Avatar format | free string ≤ 500 chars | `users/users.constants.ts` |
| §9 | Max notifications/day | users may only lower: 0..5 | `users/users.constants.ts` |
| §9 | Quiet-hour ranges / window over midnight | ≤ 5 ranges; window must be start < end | `users/users.constants.ts`, `users/settings-rules.ts` |
| §8 | Roast modes | only FIXED accepted, others → 400 | `users/users.constants.ts` |
| §21 | trackingConsentAt semantics | time of the latest consent decision (given or withdrawn) | `users/users.service.ts` |
| §21 | Data retention after consent withdrawal | screen-time data kept; uploads refused; open limit cycles marked dataComplete=false | `users/users.service.ts` |
| §21 | Scrubbing user from published group WeeklyReports / RankingSnapshot on account deletion | not scrubbed | `users/users.service.ts#deleteAccount` |
| §15 | Group ownership when owner deletes account | transfer to longest active member; empty group deleted | `users/users.service.ts#deleteAccount` |
| §21 | Export format | raw JSON dump | `users/users.service.ts#exportData` |
| §6 | Max active goals | 30 (`PROVISIONAL_MAX_ACTIVE_GOALS`) | `goals/goals.constants.ts` |
| §6 | Max checkpoints per goal | 30 | `goals/goals.constants.ts` |
| §6 | Checkpoint weighting | equal weights (Checkpoint.weight ignored) | `goals/progress-calc.ts` |
| §6 | Checkpoints on cyclic goals | not allowed (no per-cycle reset rules) | `goals/goal-rules.ts` |
| §6 | Changing goal type | not allowed (400 GOAL_TYPE_IMMUTABLE) | `goals/goals.service.ts#update` |
| §6 | Manual status transitions | ACTIVE↔SUSPENDED, →ARCHIVED, ARCHIVED→ACTIVE; COMPLETED only via /complete | `goals/goals.service.ts` |
| §6 | Completing all checkpoints | does NOT auto-complete a ONE_TIME goal | `goals/progress.service.ts` |
| §6 | Non-periodic QUANTITATIVE reaching target | auto-completes the goal | `goals/progress.service.ts#addProgress` |
| §6 | Correcting wrong values (negative progress) | rejected (400 INVALID_VALUE), no undo endpoint for values | `goals/progress.service.ts` |
| §6 | RECURRING over-completion | rejected once the cycle is full (409 CYCLE_ALREADY_COMPLETED) | `goals/progress.service.ts` |
| §6 | "progress" of SCREEN_TIME_LIMIT | 1 while within limit, else 0 | `goals/progress-calc.ts` |
| §19.1 | Version rules when recurrence period changes | live plan used (old snapshots incomparable) | `goals/cycles.service.ts#planForPeriod` |
| §19.4 | Client clock skew anomaly | > 10 min → flag, accept | `goals/goals.constants.ts` |
| §19.1 | Max manual value per op | 100 000 (any unit) → reject + flag | `goals/goals.constants.ts` |
| §19.4 | Impossible time values | per goal per day: minutes ≤ 1440, hours ≤ 24 (physical cap) | `goals/goals.constants.ts#DAILY_UNIT_CAPS` |
| §23 | Offline ops replayed later | booked into the cycle of SERVER time, clientTimestamp only stored | `goals/progress.service.ts` |
| §13 | Rest days | only today/future editable, ≤ 90 days ahead | `goals/goals.constants.ts`, `goals/rest-days.service.ts` |
| §5.1 | Definition of "today's plan" | see doc comment of `buildTodayItems` | `goals/today-plan.ts` |
| §5.1 | Deadlines shown | next 7 days, max 5 | `goals/goals.constants.ts`, `dashboard/dashboard.constants.ts` |
| §5.1 | Mood thresholds | DISAPPOINTED from 12:00 local if 0 % | `dashboard/dashboard.constants.ts`, `dashboard/mood.ts` |
| §17 | How long a new report is advertised | 7 days | `dashboard/dashboard.constants.ts` |
| §10/§19.3 | Backfill window | 30 days | `screen-time/screen-time.constants.ts` |
| §19.4 | OS counter tolerance | 5 min | `screen-time/screen-time.constants.ts` |
| §19.4 | Device clock skew anomaly | > 10 min | `screen-time/screen-time.constants.ts` |
| §19.4 | Decreased / vanished screen-time for same device+day | flagged; new value stored (latest upload wins) | `screen-time/screen-time.service.ts` |
| §10 | Max monitored apps | 50 | `screen-time/screen-time.constants.ts` |
| §10 | Multi-device | usage summed across devices, day COMPLETE if any device complete | `screen-time/screen-time.rules.ts`, `goals/cycles.service.ts` |
| §10 | Exceeded per-app limits for WEEK/MONTH summary | worst day per app | `screen-time/screen-time.service.ts#exceededLimits` |
| §23 | Device tz ≠ profile tz (travel) | profile tz wins; dates validated against it | `screen-time/screen-time.service.ts#upload` |
| §23 | Timezone change mid-period | existing cycles keep their dates, new cycles use new tz | `users/users.service.ts` |
| §21 | CORS origins | all (or `CORS_ORIGIN` env) | `main.ts` |
