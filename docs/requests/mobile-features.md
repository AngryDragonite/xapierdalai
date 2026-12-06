# Requests from mobile-features

## 1. (Optional, later) codegen'd TurboModule for ScreenTime — `mobile/package.json` (integrator)

Current state: `ScreenTimeModule` is a `ReactContextBaseJavaModule` registered via `BaseReactPackage`
(`isTurboModule = false`) and reached from JS through the **TurboModule interop layer**, which RN 0.88 stable
enables by default (`ReactNativeNewArchitectureFeatureFlagsDefaults.useTurboModuleInterop() = true`;
`TurboModuleRegistry.get()` falls back to it). **No package.json change is needed today.**

If the integrator wants a real codegen'd TurboModule (e.g. if interop is turned off/removed in a future RN),
add to `mobile/package.json` (top level):

```json
"codegenConfig": {
  "name": "XapierdalAISpecs",
  "type": "modules",
  "jsSrcsDir": "src/native",
  "android": {
    "javaPackageName": "com.xapierdalai.screentime"
  }
}
```

Then (mobile-features will do this part): make `ScreenTimeModule` extend the generated
`com.xapierdalai.screentime.NativeScreenTimeSpec` (override the same 4 methods, `getDailyUsage` params become
`Double, ReadableArray, Double, Double, Promise`), and set `isTurboModule = true` in `ScreenTimePackage`.
The JS spec `src/native/NativeScreenTime.ts` is already codegen-compatible (uses `TurboModuleRegistry.get`,
nullable on purpose for iOS/jest).

## 2. Background periodic screen-time sync — new dependency (TODO spec §10 "interwały")

Provisional strategy now: sync on app start + each return to foreground (throttled 15 min) + manual/pull-to-refresh,
with backfill of up to 6 past days. For true background sync request:
- `androidx.work:work-runtime-ktx` (Gradle dep in `mobile/android/app/build.gradle` — mobile-features owns it,
  but needs approval as a new library), plus either a native uploader (needs the access token in native storage —
  mobile-core's api client keeps it in AsyncStorage) or a Headless JS task registered in `mobile/index.js`
  (mobile-core owns index.js).
Needs a product decision on the interval first.

## 3. Backend contract clarifications (backend-core / backend-social / backend-ai)

- `GET /groups/:id/members/:userId/goals` and `/screen-time` have no DTO in shared. Mobile parses defensively:
  goals = `{id?, title?|null, progress?(0..1)|null, visibility?}[]` (or `{goals: [...]}`); screen time =
  `{visibility?, totalMs?, completeness?, apps?: {packageName, label?, foregroundMs}[]}`.
  Proposed shared types: `SharedMemberGoalDto`, `SharedMemberScreenTimeDto` with exactly those fields.
- `RankingEntryDto.score` units: mobile assumes COMPLETION = 0..1 (or 0..100), SCREEN_TIME = ms,
  IMPROVEMENT = percent, STREAK = days. Please confirm.
- `GET /reports/:id/my-fragment`: mobile treats `null`/204/empty heading+body as "no own section".
- Push payloads: mobile routes `data.type = 'REPORT'` (+ `reportId`) and `'TAUNT'`. Please use these keys
  in `NotificationsService.sendPush`.
- `POST /taunts` 403 when the target disabled taunts / blocked, 429 when rate-limited – mobile shows dedicated copy.
