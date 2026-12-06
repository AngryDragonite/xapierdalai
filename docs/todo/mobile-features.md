# Spec TODOs – mobile-features (provisional values, all in `mobile/src/features/config.ts` unless noted)

| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §10, §19.3 | How many past days to backfill | `PROVISIONAL_BACKFILL_DAYS = 6` | config.ts → `src/native/screenTime.ts` |
| §10 | Assumed OS usage-event retention for completeness heuristic | `PROVISIONAL_OS_EVENT_RETENTION_DAYS = 6` | config.ts → native `getDailyUsage` |
| §10 "agregacja sesji" | Gap merging foreground intervals into one launch/session | `PROVISIONAL_SESSION_GAP_MS = 30 s` | config.ts → native `UsageAggregator` |
| §10 "interwały" | Sync interval / background sync | app start + foreground (min 15 min apart, `PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS`) + manual; WorkManager requested | `src/native/screenTime.ts` `startScreenTimeAutoSync` |
| §10 "wiele urządzeń" | Multi-device merging | random per-install `deviceId` sent with every upload; merging = backend | `getDeviceId()` |
| §10 "przeglądarki" | Browsers counted? | only packages the user selected as monitored | – |
| §10 / §18 | Night window | 00:00–05:00 + 23:00–24:00 of the same calendar day | `ScreenTimeModule.buildWindow` (Kotlin) |
| §17 "forma reakcji" | Report reaction emoji set | `💀 😂 🔥 🤡 👏` (+ any already used) | `PROVISIONAL_REPORT_REACTION_EMOJIS` |
| §17 "szablony grafik" | Share-card template | 360×450 dark card, accent #ff4d6d | `PROVISIONAL_SHARE_CARD`, `src/features/FragmentCard.tsx` |
| §16 | Default ranking tab / order | COMPLETION first | `PROVISIONAL_DEFAULT_RANKING` |
| §15 "forma reakcji" | Feed reactions | RESPECT / LOL / „Nie wierzę Ci” toggles (from shared `ReactionType`) | `SocialScreen.tsx` |
| §20 | Copy dependent on personality/roast level | single generic set at ~level 2, no profanity | `src/features/copy.ts` |
| §5 "identyfikacja wizualna" | Colors/visual identity | local dark palette, to be replaced by mobile-core theme | `src/features/ui.tsx` |
| §24 | iOS screen time | out of scope – all native calls are no-ops on iOS | `src/native/screenTime.ts` |
