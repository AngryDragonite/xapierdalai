# mobile-features – notes

## Implemented
- **Android native module `ScreenTime`** (`mobile/android/app/src/main/java/com/xapierdalai/screentime/`):
  `ScreenTimeModule.kt` (isUsageAccessGranted via AppOpsManager OPSTR_GET_USAGE_STATS, openUsageAccessSettings,
  listLaunchableApps via launcher-intent query, getDailyUsage via UsageStatsManager.queryEvents),
  `UsageAggregator.kt` (pure Kotlin: foreground ms, launches with session-gap merging, longest session,
  night ms 23–05, hourly[24]; DST-safe local boundaries), `ScreenTimePackage.kt` (registered in `MainApplication.kt`).
  Manifest: `PACKAGE_USAGE_STATS` (tools:ignore ProtectedPermissions) + `<queries>` launcher intent.
  Only usage events are read – never content.
  - **Architecture choice:** legacy-style `ReactContextBaseJavaModule` served by the **TurboModule interop layer**
    (on by default in RN 0.88 stable: `ReactNativeNewArchitectureFeatureFlagsDefaults.useTurboModuleInterop() = true`),
    so no `codegenConfig` / package.json change. JS spec `src/native/NativeScreenTime.ts` is codegen-compatible;
    migration block in `docs/requests/mobile-features.md`.
  - `complete=false` when permission missing, day older than provisional retention, no events at all that day, or OS
    history doesn't reach before the day; then `launches = null`.
- **`src/native/screenTime.ts`** – contract API (`isUsageAccessGranted`, `openUsageAccessSettings`,
  `listLaunchableApps`, `syncScreenTimeNow`) + `syncScreenTimeDetailed`, `startScreenTimeAutoSync(getConsent?)`,
  `isScreenTimeSupported`. Sync: consent (from arg or GET /me) → permission → today + up to 6 missing past days
  (synced-complete days in AsyncStorage) → POST /screen-time/upload per day with persisted random `deviceId`.
  Permission revoked → one `permissionGranted:false` upload for today. Single in-flight sync. iOS: no-ops.
- **Screens**: ScreenTime (range D/W/M, total + previous-period %, completeness badge + explanation, 0 min vs no data,
  day strip with dashed "no data" bars, per-app bars, launches when reliable, limits, limits editor → PUT
  /screen-time/apps, AI comment + fallback note + report, permission CTA with re-check on foreground, sync button,
  pull-to-refresh = sync). Social (friends / groups / feed / taunts; add/accept/remove/block/report; create/join/share
  invite via react-native-share; feed reactions with optimistic toggle + rollback; taunt modal with templates +
  "Niech AI coś wymyśli", 429/403 copy). GroupDetail (rankings tabs with INCOMPLETE_DATA/NOT_SHARED badges, members
  with level/rank/weekly title/roastOptIn, drill-down to shared goals & screen time, taunt, report, mute, leave with
  confirm, link to group reports). Reports (group filter, current week highlighted, honest PENDING/GENERATING/FAILED).
  ReportDetail (intro, sections – own highlighted, titles, summary, emoji reactions, report content, share own
  fragment: GET /reports/:id/my-fragment → off-screen `FragmentCard` → view-shot → share).
- **Push**: `src/features/push.ts` – `registerPushTapRouting(navRef)` (onNotificationOpenedApp + getInitialNotification)
  and pure `routeNotification(navRef, data)`: `REPORT`(+reportId) → ReportDetail (else Reports), `TAUNT` → Social
  `{section:'taunts'}`. Usage snippet in file header.
- Copy: `src/features/copy.ts` (+ `describeError` → humor headline + `code (HTTP n) – message`, retry everywhere).

## For mobile-core / integrator
- Route names assumed in `src/features/routes.ts` (`Social`, `GroupDetail`, `Reports`, `ReportDetail`, `ScreenTime`).
  Change only that file if navigation uses other names. Reports accepts optional `{groupId}`, Social optional `{section}`.
- Call `startScreenTimeAutoSync(() => me?.settings.trackingConsent)` once in the authed root (returns unsubscribe),
  and `registerPushTapRouting(navRef)` in `NavigationContainer.onReady`.
- UI uses a local palette (`src/features/ui.tsx`) – swap for mobile-core theme when ready.

## How to test
- `cd mobile && npx jest src/features src/native src/screens` → 3 suites / 27 tests (sync backfill & revoked
  permission, fragment card own-data only, completeness mapping, push routing, error copy, screen smoke renders).
- `cd mobile/android && ANDROID_HOME=$HOME/Android/Sdk ./gradlew :app:compileDebugKotlin :app:testDebugUnitTest`
  → compiles; 5 JVM tests for `UsageAggregator` pass (junit added as `testImplementation` in app/build.gradle).
- Manual: Android device → Screen Time screen → "Otwórz ustawienia" → grant usage access → "Synchronizuj teraz".

## Known gaps
- No real background sync (WorkManager needs new dep – see requests). Android keeps usage events only a few days.
- Member drill-down & ranking score units are parsed defensively (no shared DTO) – see requests §3.
- Off-screen capture relies on the view being laid out at left:-10000; verify on device (some OEMs).
- Copy is not personality/roast-level aware yet.
