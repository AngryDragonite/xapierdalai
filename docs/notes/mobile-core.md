# mobile-core – notes

## Implemented
- **App root** (`App.tsx`): SafeArea → SessionProvider → RewardsProvider → CompletionGateProvider → RootNavigator. `index.js` registers a guarded FCM background handler.
- **API** (`src/api`): `client.ts` keeps `api.*`, `ApiError`, `setAccessToken`; adds `setTokens`, single-flight refresh on 401 (retry once; failure → session signed out via `setAuthListener`), `describeError`. `uuid.ts` (v4 generator), `useApiQuery.ts` (GET hook with optional offline cache).
- **Session** (`src/state/session.tsx`): `useSession()` keeps `me/refreshMe/signOut` + `status` (loading/signedOut/onboarding/ready), login/register, updateSettings/updateProfile, deleteAccount, `offline`, `pendingOps`, `syncVersion`. Caches MeDto; dashboard cached via `useApiQuery(cacheKey)`.
- **Outbox** (`state/outbox.ts` pure, `state/storage.ts` instance, `state/progress.ts`): progress mutations carry ONE clientOpId per intent; network failure → queued; replay FIFO, single-flight, same clientOpId (server dedupes), 4xx dropped, network/5xx/401 kept. Replayed on foreground, every 30 s while ops are pending.
- **Navigation** (`src/navigation`): Auth stack (Intro, Auth) → Onboarding stack (8 screens; step 11 = switch to dashboard after `onboardingCompleted`) → Root stack [Tabs(Dashboard, Goals, ScreenTime, Social, Reports, Profile), GoalEditor, GoalDetail, Settings*, MonitoredAppsSettings, GroupDetail{groupId}, ReportDetail{reportId}]. Route names match `src/features/routes.ts`; `navigationInChildEnabled` is on so feature screens can navigate to tab names. `registerPushTapRouting(navRef)` in onReady; `startScreenTimeAutoSync` in the logged-in stack. Global `ReactNavigation.RootParamList` is declared.
- **Theme / copy**: provisional palette & tokens, emoji characters per personality × mood. Copy base personality × band (L1, L23, L45) with downward-only fallback; `t()`, `tAll()`, `useCopy()`, `statsConfrontation()` (real numbers only).
- **Fake anti-cheat** (`components/antiCheat`): pure `machine.ts` + `CompletionGateProvider/useCompletionGate/<CompletionGate>`. 5 mechanics, "Pomiń" always visible, cancel, hard caps, reduce motion/screen reader → no moving button, one clientOpId, one API call, errors shown with retry (same id).
- **Rewards**: toasts (XP, cap, achievements), level-up modal, legendary praise full-screen modal (Animated, view-shot + react-native-share), duplicates acknowledged.
- **Screens**: onboarding (11 steps), dashboard, goals list/editor/detail (checkpoints, add value, complete/uncomplete, history, suspend/archive/delete, rest days), profile + settings (character, notifications, privacy/tracking/fun toggles, monitored apps, account/logout/delete with double confirm).

## How to test
`cd mobile && npx jest` (copy bands/no vulgarity at level 1, gate state machine incl. fuzz, outbox dedupe/replay, app boot smoke). `npx tsc --noEmit` is clean for the whole app.

## Known gaps
- The App smoke test mocks the navigator (jest config doesn't transform @react-navigation, see requests).
- No NetInfo package: offline is detected from failed requests; replay runs on foreground/interval.
- Gate "stats confrontation" outside dashboard uses the dashboard cached today; otherwise it's not offered.
- Date inputs are text fields (no date picker package).
