# Work split & rules for parallel agents

Repo layout:
- `shared/src/index.ts` – shared DTO/enum contract (copied into `backend/src/shared` and `mobile/src/shared` by `npm run sync:shared`; never edit the copies).
- `backend/` – NestJS 11 + Prisma 6 (`backend/prisma/schema.prisma`), global prefix `/api`.
- `mobile/` – React Native 0.88 (TypeScript), Android first.
- `docs/SPEC.md` – the functional spec (Polish). `docs/API.md` – REST contract.

## Ownership (edit ONLY your own paths)
| Agent | Owns |
|---|---|
| backend-core | `backend/src/main.ts`, `backend/src/common/**`, `auth/**`, `users/**`, `goals/**`, `screen-time/**`, `dashboard/**`, `backend/test/**` |
| backend-gamification | `backend/src/gamification/**` |
| backend-ai | `backend/src/ai/**`, `backend/src/notifications/**`, `backend/src/reports/**` (incl. weekly titles) |
| backend-social | `backend/src/social/**` |
| mobile-core | `mobile/App.tsx`, `mobile/index.js`, `mobile/src/{api,state,navigation,theme,copy,components}/**`, `mobile/src/screens/{onboarding,auth,dashboard,goals,profile}/**`, `mobile/__tests__/**` |
| mobile-features | `mobile/src/screens/{screentime,social,reports}/**`, `mobile/src/features/**`, `mobile/src/native/**`, `mobile/android/**` |

Integrator-owned (do NOT edit): `shared/src/index.ts`, `backend/prisma/schema.prisma`, `backend/src/app.module.ts`, `package.json` files, `docs/API.md`, `docs/AGENTS.md`, `TODO.md`.

## Cross-module contracts (already stubbed – implement, keep signatures)
- `GamificationService` (`backend/src/gamification/gamification.service.ts`): `onEvent`, `getProfileStats`, `getGoalStreak`, `flagAnomaly`, `rankForLevel`, `isLegendaryUnlocked`. Global module.
- `NotificationsService` (`backend/src/notifications/notifications.service.ts`): `onUserEvent`, `registerDeviceToken`, `sendPush`. Global.
- `AiService` (`backend/src/ai/ai.service.ts`): `getComment`, `sampleRoast`, `generateTaunt`. Global, never throws.
- `ActivityService` (`backend/src/social/activity.service.ts`): `publish`. Global.
- `PrismaService` (`backend/src/common/prisma.service.ts`), auth decorators `@Public()`, `@CurrentUser()` (`backend/src/common/auth.decorators.ts`). Global JWT guard is installed by backend-core.
- Any module may READ any Prisma table. WRITE only your own domain tables (goals/progress → core, xp/streaks/achievements/anomalies → gamification, ai messages/reports/titles → ai, friends/groups/feed/taunts/rankings/moderation → social). Account deletion (core) may delete everything for the user.
- Mobile: `mobile/src/api/client.ts` (`api.get/post/patch/put/del`, `ApiError`) and `mobile/src/state/session.tsx` (`useSession()`) are owned by mobile-core; keep their exports. Navigation (mobile-core) imports default exports from `mobile/src/screens/screentime/ScreenTimeScreen.tsx`, `social/SocialScreen.tsx`, `social/GroupDetailScreen.tsx` (param `{groupId}`), `reports/ReportsScreen.tsx`, `reports/ReportDetailScreen.tsx` (param `{reportId}`).
- mobile-features exposes `mobile/src/native/screenTime.ts` with: `isUsageAccessGranted(): Promise<boolean>`, `openUsageAccessSettings(): Promise<void>`, `listLaunchableApps(): Promise<{packageName,label}[]>`, `syncScreenTimeNow(): Promise<void>` (collect + upload today and missing past days). mobile-core calls these from onboarding/settings. Until it exists, import it anyway – integrator fixes up.

## Rules
1. Use Node 20.20: prefix shell commands with `export PATH=$HOME/.nvm/versions/node/v20.20.2/bin:$PATH;`.
2. Do NOT run `npm install` (parallel installs corrupt node_modules). Already installed – backend: @nestjs/{config,jwt,passport,schedule}, passport-jwt, bcryptjs, class-validator, class-transformer, @prisma/client 6, firebase-admin, @anthropic-ai/sdk, jest. Mobile: @react-navigation/{native,native-stack,bottom-tabs}, react-native-screens, react-native-safe-area-context, @react-native-async-storage/async-storage, react-native-view-shot, react-native-share, @react-native-firebase/{app,messaging}. Need something else? Write it in your notes file and work around it.
3. Need a schema / shared-type change? Do NOT edit those files. Write the exact change in `docs/requests/<agent>.md`. For local-only types define them inside your own folder.
4. Spec TODOs: never decide business rules yourself. Use a clearly named provisional constant (e.g. `PROVISIONAL_DAILY_XP_CAP`) in one config file in your area, add a `// TODO(spec §N): …` comment, and list each one in `docs/todo/<agent>.md` (section, what's undecided, provisional value, where in code).
5. Out of scope (spec §24) – do not build.
6. Typecheck your own files: backend `npx tsc --noEmit -p tsconfig.json 2>&1 | grep 'src/<your-dir>'`; mobile `npx tsc --noEmit 2>&1 | grep 'src/<your-dir>'`. Other agents' files may be mid-edit – ignore their errors.
7. Tests: unit tests next to code (`*.spec.ts` backend / `__tests__` mobile) with mocked Prisma. PostgreSQL is NOT available in this environment (Docker daemon off) – don't try to run migrations.
8. User-facing texts in Polish. Humor and vulgarity per spec are intended, user-opt-in (roast level). Never attack appearance, health, disability or other sensitive traits.
9. When done, write `docs/notes/<agent>.md`: what's implemented, what's stubbed/provisional, how to test, known gaps. Keep it short.
