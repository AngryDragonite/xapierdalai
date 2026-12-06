# mobile-core – provisional values & open spec TODOs

All constants live in `mobile/src/state/provisional.ts` unless noted.

| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §11 | fake anti-cheat probability | `PROVISIONAL_DEFAULTS.fakeAntiCheatProbability` (0.15, shared) | `components/antiCheat/CompletionGate.tsx` |
| §11 | max attempts / max duration / #dodges / #fake replies / #questions / analysis length | `PROVISIONAL_ANTI_CHEAT_LIMITS` (8 taps, 20 s, 4 dodges, 3 replies, 2–3 questions, 2.2 s) | `state/provisional.ts`, `components/antiCheat/machine.ts` |
| §6/§15 | default visibility of new goals (no user setting exists) | `PROVISIONAL_DEFAULT_GOAL_VISIBILITY = 'PRIVATE'` | goal editor, privacy settings note |
| §6 | units list | `PROVISIONAL_UNIT_SUGGESTIONS` (free text allowed) | goal editor |
| §6 | goal type labels / which fields per type | `screens/goals/goalMeta.ts`, `GoalEditorForm.tsx` (checkpoints only for ONE_TIME/QUANTITATIVE, recurrence for RECURRING/TIME_BASED/SCREEN_TIME_LIMIT, type not editable after creation) | goals |
| §9 | UI range for daily notification budget | 0–10 | `PROVISIONAL_NOTIFICATION_BUDGET_RANGE` |
| §10 | default "counts as distraction" for a newly selected app | `true` (user flips per app) | `PROVISIONAL_DEFAULT_COUNTS_AS_DISTRACTION` |
| §23 | outbox retry interval | 30 s while app open + on foreground | `PROVISIONAL_OUTBOX_RETRY_MS` |
| §5.2 | rest-day management window | next 14 days | `PROVISIONAL_REST_DAYS_WINDOW_DAYS` |
| §5.6 | XP history rows | 30 | `PROVISIONAL_XP_HISTORY_LIMIT` |
| §4 | user avatars | emoji set | `PROVISIONAL_USER_AVATARS` |
| §4 | login methods | email+password only | `screens/auth/AuthScreen.tsx` |
| §4/§21 | minimum age / access to strong roast levels | not implemented | `RoastLevelScreen.tsx`, `AuthScreen.tsx` |
| §4/§8 | default personality / roast level | shared `PROVISIONAL_DEFAULTS` | onboarding |
| §7 | character names, looks, catchphrases | `copy/meta.ts` `PERSONALITY_INFO`; emoji avatars in `theme/index.ts` | |
| §8 | level names | spec draft names in `ROAST_LEVEL_INFO` | `copy/meta.ts` |
| §8 | roast modes DYNAMIC/RANDOM/CHAOS | not offered, only FIXED | `SettingsCharacterScreen.tsx` |
| §5 | bottom navigation layout/icons | 6 tabs with emoji icons | `navigation/RootNavigator.tsx` |
| §20 | palette, typography, animations, sounds, message base | `theme/index.ts`, `copy/texts.ts` | |
| §14 | legendary praise animation / badge art | Animated spin+glow+spring, emoji badge | `components/rewards/LegendaryPraiseModal.tsx` |
| §21 | report reasons for "Zgłoś" | 4 generic reasons | `components/ReportContentButton.tsx` |
| §21 | data export format, retention, ToS/privacy policy | not exposed | `SettingsAccountScreen.tsx` |
| §9 | FCM token refresh, google-services.json | not done; push fully guarded | `state/push.ts`, `index.js` |
| §2 | API base URL per build flavor | `http://localhost:3000/api` (+ `adb reverse tcp:3000 tcp:3000`) | `api/client.ts` |
| copy | band 2–3 uses only mild swearing (level 2 = "sporadyczne łagodne"), strong words only in 4–5 | | `copy/texts.ts` |
| copy | Polish gendered verb forms (texts use masculine like the spec examples) | | `copy/texts.ts` |
