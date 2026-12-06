# backend-core – notes

## Implemented
- `main.ts`: prefix `/api`, global ValidationPipe (whitelist/transform, errors → `VALIDATION_FAILED`), `ApiExceptionFilter`
  (every error → `ApiErrorDto`; Prisma P2002 → 409 CONFLICT, P2025 → 404 NOT_FOUND, other → 500 INTERNAL_ERROR), CORS.
- `common/`: `AppException` + helpers (`errors.ts`), `clock.ts` (testable "now"), `time.ts` (Intl-only tz/period math,
  weeks start Monday), `jwt-auth.guard.ts` (global, honours `@Public()`), validators (`IsIanaTimeZone`, `IsDateKey`),
  `testing/fake-prisma.ts` (in-memory Prisma subset for unit tests) + `testing/stubs.ts`.
- Auth: register/login/refresh/logout. bcryptjs, JWT access 15 min (`JWT_SECRET`), opaque refresh tokens stored as
  sha256, single-use rotation, reuse of a revoked token revokes all the user's sessions. Register creates
  UserSettings + UserStats (optional `timezone` in body). `JWT_REFRESH_SECRET` is unused (refresh tokens are opaque).
- Users: `/me`, profile, settings (cross-field validation, consent decision time, withdrawal marks open limit cycles
  incomplete and stops uploads), device tokens → NotificationsService, `DELETE /me` (one transaction, social rows
  removed, group ownership transferred), `/me/export`.
- Goals: CRUD for 5 types with per-type validation (`goal-rules.ts`), checkpoints, GoalVersion snapshot on create and
  every PATCH/checkpoint add (snapshot has top-level `targetValue`, `limitedPackages`, …), soft delete, history.
  `CyclesService`: lazy cycles (DAY/WEEK/MONTH, user tz), target frozen from the plan version valid at period start.
  `ProgressService`: all ops idempotent (ProgressEntry unique + IdempotencyRecord holding the original response,
  P2002 race → replay), append-only undo with `revertsEntryId`, anomaly flags, after-commit side effects:
  `GamificationService.onEvent` (rewards merged into `ProgressResultDto`), `ActivityService.publish(userId,
  TASK_DONE|LONG_GOAL_DONE, {percent}, goalId)`, `NotificationsService.onUserEvent(TASK_DONE / DAY_PLAN_DONE)`.
  CYCLE_COMPLETED is emitted for every cycle reaching its target (incl. DAY cycles); limit cycles are judged after
  the period ends and only with complete data. GOAL_CREATED / GOAL_DELETED emitted.
  For RECURRING goals `GOAL_COMPLETED`/`GOAL_UNCOMPLETED` = one occurrence (entry has `cycleId`); for ONE_TIME /
  non-periodic QUANTITATIVE they mean the whole goal (`cycleId` null).
  Rest days: `/rest-days` (whole day or per goal), plus `restWeekdays` on goals.
- Screen time: monitored apps GET/PUT (replace), upload (consent required, validation, per-device upsert,
  ScreenTimeSync with clock skew, anomalies, LIMIT_EXCEEDED on crossing for per-app limits and limit goals,
  automatic SCREEN_TIME_LIMIT cycle update with AUTO_SCREEN_TIME entries), summary DAY/WEEK/MONTH with previous
  period (null = no data ≠ 0), per-day completeness COMPLETE/PARTIAL/MISSING/NO_PERMISSION, AI comment.
- Dashboard: plan, mood (`dashboard/mood.ts`, pure), deadlines, screen time today (null without consent),
  exceeded limits, latest published weekly report ≤ 7 days, `lastComment`.

## How to test
`cd backend && npx jest src/goals src/screen-time src/dashboard src/auth src/users src/common` → 10 suites, 53 tests.
`test/app.e2e-spec.ts` needs a migrated Postgres: `E2E_DATABASE=1 npm run test:e2e` (skipped otherwise).
DI of the core modules was boot-checked with stubbed contract services (all 30 routes mapped).

## Known gaps / for the integrator
- Booting the full AppModule failed at the time of writing in backend-ai's `AiContextBuilder`
  (`GamificationService` undefined at index 1 – probably a circular import), not in core modules.
- `@nestjs/jwt` 12 is ESM-only too: `auth.service.spec.ts` mocks it. See docs/requests/backend-core.md.
- `Checkpoint.xpGranted` is not written by core (gamification uses its ledger dedupe key instead).
- Test helpers in `src/common/testing/**` and `src/goals/goals.test-setup.ts` are compiled by `nest build`
  (harmless); see request to exclude them.
- Provisional rules: docs/todo/backend-core.md.
