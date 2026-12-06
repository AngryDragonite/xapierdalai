# mobile-core requests

1. **jest.config.js (integrator)** – allow rendering the real navigator in tests:
   ```js
   module.exports = {
     preset: '@react-native/jest-preset',
     transformIgnorePatterns: [
       'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|@react-native-async-storage|@react-native-firebase|react-native-share|react-native-view-shot)/)',
     ],
   };
   ```
   Until then `__tests__/App.test.tsx` mocks `RootNavigator`.
2. **shared (optional)** – `UserSettingsDto.defaultGoalVisibility?: Visibility` so the default for new goals is a user setting instead of `PROVISIONAL_DEFAULT_GOAL_VISIBILITY` (spec §15 privacy).
3. **backend-gamification / shared** – `RewardsDto.achievementsUnlocked` are codes; mobile maps them to titles via `GET /gamification/achievements`. Returning `{code,title}[]` would save a request (additive field is fine).
4. **mobile-features / android** – `AndroidManifest.xml` needs `<uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>` (Android 13+ prompt in `state/push.ts`) and `google-services.json` + gradle plugin for FCM.
5. **backend-core** – `GET /rest-days` should return `date` as `YYYY-MM-DD` (mobile compares `date.slice(0,10)`), and accept `DELETE /rest-days?date=&goalId=`; `PATCH /goals/:id` must accept `{status}` alone (used for suspend/resume/archive).
