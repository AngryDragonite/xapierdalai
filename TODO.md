# XapierdalAI – nierozstrzygnięte decyzje (TODO)

Zgodnie ze spec §3: wszystkie poniższe reguły mają **tymczasowe, jawnie oznaczone wartości** (komentarze `TODO(spec §N)` w kodzie). Funkcjonalności zależne od nich nie są produkcyjnie ukończone, dopóki decyzje nie zapadną.

## Poprawki po pierwszym teście na telefonie (2026-12-06)
1. **Awatary postaci (babcia / trener / generał)** – wygenerować grafiki: 3 postacie × 4 nastroje (DISAPPOINTED, NEUTRAL, GRUDGING_RESPECT, FURIOUS). Teraz to emoji + odznaka nastroju: `mobile/src/components/Character.tsx`, `CHARACTER_EMOJI`/`MOOD_EMOJI` w `mobile/src/theme`. Do tego domyślne awatary użytkownika (`UserAvatar`, obecnie 🙂).
2. **Onboarding 9/11 – wybór aplikacji do monitorowania** (`mobile/src/screens/onboarding/MonitoredAppsEditor.tsx`):
   - dodać ikony aplikacji – moduł natywny ich nie zwraca (`listLaunchableApps` daje tylko `packageName` + `label`); dołożyć ikonę jako PNG base64 (`ScreenTimeModule.kt` + `NativeScreenTime.ts`), najlepiej z cache;
   - usunąć wyświetlanie nazwy pakietu (np. `com.google.android.youtube`) pod nazwą aplikacji;
   - checkboxy ☑️/⬜ zamienić na własny komponent (patrz pkt 3).
3. **Emoji → własne ikony w jednym stylu** – zestaw ikon (SVG, np. `react-native-svg`) zamiast emoji w całym UI: menu profilu, odznaki nastroju, raporty, nagrody, checkboxy itd.
4. **Bez „technicznych” dopisków, brak danych = żart zamiast zmyślania**:
   - usunąć „(tekst ogólny – nie analiza Twoich danych)” – `DashboardScreen.tsx` (przy `isFallback`) i `copy.screenTime.aiFallback` w `ScreenTimeScreen.tsx`; flaga `isFallback` zostaje w API (ukrywa przycisk zgłaszania);
   - puste stany pisać w klimacie apki, np. „Brak danych – czy może brak chęci do roboty?” (np. `DashboardScreen.tsx` „Brak danych screen time…”, legenda wykresu w `ScreenTimeScreen.tsx`); dalej nigdy nie wymyślać liczb (fallbacki w `backend/src/ai/fallbacks.ts` już tego pilnują).
5. **Regulamin i polityka prywatności** – treść (dane screen time, AI, znajomi/grupy, zgłaszanie, usuwanie konta, retencja, wiek), hosting pod publicznym URL, linki w rejestracji (akceptacja) i w `SettingsAccountScreen.tsx` (teraz „wkrótce”). Wymagane przez Google Play (Usage Access + dane użytkownika + treści od użytkowników/AI).
6. **Tryb „z cenzurą”** – przełącznik w ustawieniach: przekleństwa częściowo wygwiazdkowane (np. „k*rwa”, „p*erdolić”), niezależnie od poziomu roastu. Maskowanie w aplikacji na podstawie list z `backend/src/ai/validation/word-lists.ts` (przenieść do `shared/`), dla wszystkich tekstów AI, fallbacków, zaczepek i raportów.
7. **Własne popupy zamiast systemowych `Alert.alert`** – jeden komponent modala w stylu apki (ciemny motyw, ikony z `components/Icon.tsx`, przyciski z `ui.tsx`, opcjonalnie komentarz postaci), wywoływany przez prosty hook/API (np. `confirm()`, `notify()`, `choose()` z listą opcji). Dodatkowy plus: systemowe popupy omijają tryb z cenzurą, własne nie. Do podmiany wszystkie miejsca:
   - zgłaszanie treści: `components/ReportContentButton.tsx` (wybór powodu, „Zgłoszone”, błąd), `features/moderation.ts` (zgłoszenie, nagłówki);
   - błędy zapisu: `components/useProgressAction.ts`, `screens/profile/useSettingsPatch.ts`, `GoalDetailScreen.tsx` (zapis, dzień odpoczynku);
   - potwierdzenia: archiwizacja / usunięcie celu (`GoalDetailScreen.tsx`), usunięcie konta – dwustopniowe (`SettingsAccountScreen.tsx`), wyłączenie trackingu (`SettingsPrivacyScreen.tsx`), opuszczenie grupy (`GroupDetailScreen.tsx`), usuwanie/blokowanie znajomego (`SocialScreen.tsx`).
8. **Panel admina (aplikacja webowa)** – nowy folder `admin/` w tym repo (np. React + Vite), korzysta z tego samego backendu i typów z `shared/`.
   - **Użytkownicy:** wyszukiwanie, podgląd profilu, reset hasła, ręczne dodanie użytkownika, blokada / usunięcie konta.
   - **Cele:** podgląd i edycja celów, postępów i checkpointów wybranego użytkownika.
   - **Moderacja:** kolejka zgłoszonych treści (teksty AI, zaczepki, raporty, nazwy grup) z podglądem kontekstu; akcje: odrzuć zgłoszenie, ukryj/usuń treść, ostrzeż/zablokuj użytkownika. Dziś zgłoszenia tylko się zapisują (`backend/src/social/moderation.service.ts`), nikt ich nie przegląda – a Google Play wymaga realnej moderacji.
   - **Backend:** moduł `admin` w obecnym NestJS pod `/api/admin/*`; rola konta (`USER` / `ADMIN` – dziś w bazie nie ma ról użytkownika), osobny guard, krótsze sesje adminów (najlepiej 2FA), dziennik audytu (kto, co, komu, kiedy) dla każdej akcji admina.
9. **Treść wchodzi pod pasek statusu telefonu** – na zakładkach Screen Time, Ekipa i Raporty nagłówek nachodzi na godzinę/ikony systemowe. Te ekrany używają gołego `ScrollView` zamiast `Screen` z `components/ui.tsx` (który ma `SafeAreaView`): `ScreenTimeScreen.tsx`, `SocialScreen.tsx`, `ReportsScreen.tsx`. Opakować w `Screen`/`SafeAreaView` z `edges={['top']}` zamiast dokładać piksele na sztywno (wysokość paska różni się między telefonami).
10. **Automatyczna synchronizacja screen time** (bez klikania „Synchronizuj teraz”):
    - **Na pierwszym planie:** sync przy wejściu na zakładkę Screen Time + co kilka minut, gdy apka jest otwarta; po auto-syncu odświeżać widok (dziś `startScreenTimeAutoSync` w `native/screenTime.ts` wysyła dane tylko przy starcie/powrocie do apki, max co 15 min, a ekran nie odświeża się sam).
    - **W tle:** Android WorkManager, zadanie okresowe (minimum systemowe to 15 min, bez gwarancji co do minuty, oszczędzanie baterii może je opóźniać). Najpewniej natywny worker w Kotlinie: zbiera dane (`UsageAggregator`) i wysyła je na backend z tokenem zapisanym przy logowaniu; alternatywnie Headless JS. Przy okazji wymaga to odświeżania tokena poza apką.

## Najważniejsze decyzje biznesowe do podjęcia
- §2 Modele AI: potwierdzić dostępność, identyfikatory, ceny i jakość (`AI_MODEL_SHORT`, `AI_MODEL_REPORT` w `backend/.env`).
- §4 Metody logowania (obecnie tylko e-mail + hasło), domyślna osobowość (tymczasowo TRAINER) i poziom roastu (tymczasowo 2), wymagania wiekowe.
- §8 Tryby roastu: zaimplementowany tylko FIXED; DYNAMIC/RANDOM/CHAOS i zasady eskalacji.
- §9 Algorytm planowania powiadomień, priorytety zdarzeń, limit powiadomień społecznościowych.
- §12–14 Algorytm XP, dzienny limit, progi poziomów, rangi, warunek legendarnej pochwały (tymczasowo: poziom 100) i jej ostateczne treści.
- §16 Punktacja rankingów, remisy, granice tygodnia i strefa czasowa grupy.
- §17 Termin publikacji raportu (tymczasowo niedziela 20:00), osobowość autora, długość, raporty indywidualne.
- §20 Identyfikacja wizualna, wygląd postaci, animacje, dolna nawigacja.
- §21 Regulamin, polityka prywatności, retencja danych, moderacja, usuwanie użytkownika z opublikowanych raportów.
- §22 Monetyzacja (nic nie zaimplementowano).

## Otwarte sprawy techniczne (integracja)
- PostgreSQL nie był dostępny podczas budowy – brak migracji i testów e2e na prawdziwej bazie (`npx prisma migrate dev` + `E2E_DATABASE=1`). Niezweryfikowane: blokady wierszy przy XP, filtr JSON anomalii.
- Push: brak `google-services.json` i konta serwisowego Firebase (`FIREBASE_SERVICE_ACCOUNT_PATH`) – bez nich powiadomienia są tylko logowane.
- Kolejka oczekujących powiadomień i licznik pushy społecznościowych są w pamięci procesu (jedna instancja). Propozycja: tabela `NotificationPending` (docs/requests/backend-ai.md).
- Historia członkostwa przy ponownym dołączeniu do grupy – propozycja tabeli `GroupMembershipInterval` (docs/requests/backend-social.md).
- Synchronizacja screen time w tle wymaga WorkManagera (nowa zależność) – obecnie sync przy starcie/powrocie do aplikacji i co 15 min na pierwszym planie.
- Zgłoszenia między modułami nierozpatrzone w całości: `docs/requests/*.md`.

---

## Obszar: backend-core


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

## Obszar: backend-gamification


All constants live in `backend/src/gamification/gamification.config.ts` (marked `PROVISIONAL_*` + `TODO(spec §N)`).

| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §12 | XP algorithm | checkpoint 10, value entry 5 (flat, not proportional), cycle completed 25, goal completed 50, long-term bonus 100 | `PROVISIONAL_XP_RULES` |
| §12 | Daily XP limit | 300 XP / user-local day (long-term bonus exempt) | `PROVISIONAL_DAILY_XP_CAP` |
| §12/§19.1 | Anti goal-splitting | 100 XP / goal / local day (checkpoint, value, cycle, streak bonus) | `PROVISIONAL_PER_GOAL_DAILY_XP_CAP` |
| §12 | What is a long-term goal | completed ≥ 30 days after creation | `PROVISIONAL_LONG_TERM_GOAL_MIN_DAYS` |
| §12 | Streak bonus | (streak−1, max 10) × 5 XP on cycle completion | `PROVISIONAL_STREAK_BONUS` |
| §12 | Correction after undo | on: negative ledger entry `revert:<entryId>`; undo→redo nets 0 XP (no re-award) | `PROVISIONAL_REVERT_XP_ON_UNDO` |
| §12/§14 | Can level drop | no – level is monotonic | `PROVISIONAL_LEVEL_NEVER_DECREASES` |
| §12 | Thresholds | XP to next level = 100 + 25·(L−1) (≈131k XP for L100) | `PROVISIONAL_LEVEL_CURVE` |
| §12 | Max level | 100 | `PROVISIONAL_MAX_LEVEL` |
| §12 | Rank names/levels | spec examples (1,5,10,20,30,50,75,100) | `PROVISIONAL_RANKS` |
| §12 | Achievement list | 9 code-defined sarcastic achievements | `achievements.catalogue.ts` |
| §14 | Legendary praise condition | reaching level 100 | `PROVISIONAL_LEGENDARY_PRAISE_LEVEL` |
| §14 | Final praise texts | provisional per personality (GENERAL = spec example) | `legendary-praise.texts.ts` |
| §13 | Global streak definition / min % | day counts if ≥70 % of active DAY-recurring goals (not resting) completed; no planned items → counts if any progress, else neutral; whole-day rest skipped | `PROVISIONAL_GLOBAL_STREAK_MIN_DAY_PLAN_PERCENT`, `StreakService.evaluateDay` |
| §13 | Weekly streaks | WEEK/MONTH goals count per ISO week / month when the cycle is completed; all-rest weeks NOT skipped | `StreakService.onCycleCompleted` |
| §13 | At-risk time | 20:00 local, one aggregated notification | `PROVISIONAL_STREAK_AT_RISK_HOUR` |
| §13/§15 | Streak record announcement | once per run, from length 3 | `PROVISIONAL_STREAK_RECORD_MIN` |
| §13 | Catch-up / freezing / suspended goals | not implemented; suspended/archived goals' streaks are not broken (skipped) | `StreakService.closeDay` |
| §13 | Timezone change / DST | keys via Intl in current tz; past keys not rewritten; DST days without local 00:xx closed by next event catch-up | `time.util.ts`, `gamification.scheduler.ts` |
| §19.4 | Anomaly rules | mass create/delete ≥20 created & ≥10 deleted / 24h; same checkpoint toggled ≥6 / 24h; ≥5 identical values / 10 min; value <0 or >100000; >1440 min/day; clock skew >60 min; dedupe 24h per type+subject | `PROVISIONAL_ANOMALY` |

## Obszar: backend-ai


| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §2 | Model ids, providers, prices, effort | env `AI_PROVIDER_SHORT/AI_MODEL_SHORT` (anthropic / claude-haiku-5-5), `AI_PROVIDER_REPORT/AI_MODEL_REPORT` (xai / grok-4.7); Anthropic `effort: low`; xAI endpoint `https://api.x.ai/v1/chat/completions` (override `XAI_BASE_URL`) | `ai/ai.config.ts` `PROVISIONAL_DEFAULT_MODELS`, `providers/*` |
| §2/§23 | Timeouts, max_tokens | SHORT 15 s / 1024 tok, REPORT 90 s / 8000 tok, 1 retry on transient errors | `ai/ai.config.ts` |
| §9/§17 | Output lengths | push 180, dashboard/screen-time comment 280, taunt 160, sample 220; report intro 600 / heading 80 / body 900 / summary 600 chars | `ai/ai.config.ts` |
| §5.1/§9 | How long a dashboard/screen-time comment is reused | 3 h (fallback comments 15 min) | `PROVISIONAL_COMMENT_CACHE_HOURS` |
| §4 | Sample-roast caching (public endpoint, cost protection) | 60 min per personality×level | `PROVISIONAL_SAMPLE_CACHE_MINUTES` |
| §9 | Previous-roast context | last 3 messages | `PROVISIONAL_RECENT_MESSAGES_IN_CONTEXT` |
| §21 | Moderation word lists (profanity mild/strong, slurs, sensitive topics, cheating words) | stem lists | `ai/validation/word-lists.ts` |
| §21 | Invented-number heuristic | numbers ≤ 10 free; others must be derivable from facts | `PROVISIONAL_FREE_NUMBER_MAX` |
| §20 | Fallback copy | 3 personalities × 7 groups × 3 level bands | `ai/fallbacks.ts` |
| §9 | Trigger priorities | LIMIT 90 > STREAK_LOST 85 > STREAK_AT_RISK 80 > DEADLINE 70 > DAY_PLAN_DONE 65 > LEVEL_UP 60 > STATS_WORSENED 50 > NO_PROGRESS 40 > TASK_DONE 30 > OTHER 20 > RANDOM 0 | `notifications/notifications.config.ts` |
| §9 | Immediate vs next-slot triggers | IMMEDIATE: LIMIT_EXCEEDED, STREAK_AT_RISK, STREAK_LOST, DAY_PLAN_DONE, LEVEL_UP; others wait for next slot | `PROVISIONAL_TRIGGER_MODE` |
| §9 | Planning algorithm | allowed minutes split in N equal segments, 1 random minute per segment; planner cron every 5 min; slot >60 min late is dropped | `planner.ts`, `PLANNER_CRON`, `PROVISIONAL_SLOT_MAX_LATENESS_MIN` |
| §9/§13 | Derived triggers | NO_PROGRESS after 15:00, STREAK_AT_RISK after 18:00, DEADLINE_SOON ≤ 1 day | `notifications.config.ts` |
| §9 | Event outside window/quiet hours | deferred to next allowed minute (may move to tomorrow, counts in tomorrow's budget) | `NotificationsService.handleEvent` |
| §9/§15 | Social push limit / quiet hours for social pushes | 10/day (in-memory); skipped during quiet hours | `PROVISIONAL_SOCIAL_PUSH_DAILY_LIMIT`, `sendPush` |
| §7 | Push title per character | Babcia / Trener / Generał | `PROVISIONAL_PUSH_TITLE` |
| §17 | Report day/hour | Sunday 20:00 group tz, catch-up 24 h, cron every 10 min | `reports/reports.config.ts` |
| §17 | Retry policy | max 3 attempts, lock 15 min; after last failure stays FAILED (no fallback report) | `PROVISIONAL_REPORT_MAX_ATTEMPTS` |
| §17 | Narrator personality / intensity | group owner's personality; group-wide parts ≤ min member level, sections ≤ each member's level | `report-generator.service.ts` |
| §17 | Joke memory | summaries of last 3 published reports | `PROVISIONAL_PREVIOUS_REPORTS_IN_PROMPT` |
| §17 | Individual reports for users without groups | not implemented | – |
| §16/§18 | Screen-time completeness for comparisons/titles | ≥ 5 complete days in the week | `PROVISIONAL_MIN_COMPLETE_DAYS` |
| §18 | Title conditions | thresholds in `PROVISIONAL_TITLE_RULES`; ≥ 2 eligible members; ties → all tied, all tied → nobody; multiple titles per person allowed; "postponed" = deadline moved later in a GoalVersion created that week | `reports/titles.ts`, `report-stats.service.ts` |
| §10/§18 | Social-media / Meta package sets | IG, FB, TikTok, Reddit, Snapchat, X / IG+FB | `SOCIAL_MEDIA_PACKAGES`, `META_PACKAGES` |
| §6/§16 | Weekly goal completion % | cycles in week → achieved/target; else checkpoints done by week end; ONE_TIME → 0/100; else null | `goalWeekPercent` |
| §15/§17 | Report reactions | 💀 😂 🔥 🤡 👏 🫡 | `PROVISIONAL_REPORT_REACTIONS` |
| §23 | Joined/left group mid-week; privacy changed after publish | current members who joined before week end; content not rewritten after publish | `runReport` |
| §8 | Roast modes DYNAMIC/RANDOM/CHAOS | only FIXED (user's max level) | – |

## Obszar: backend-social


All constants live in `backend/src/social/social.config.ts`.

| Spec | Undecided | Provisional value | Where |
|---|---|---|---|
| §15 | max groups per user | `PROVISIONAL_MAX_GROUPS_PER_USER = 10` (active memberships) | groups.service.ts `assertGroupLimit` |
| §15 | max members per group | `PROVISIONAL_MAX_GROUP_MEMBERS = 20` → 409 GROUP_FULL | groups.service.ts `join` |
| §15 | group name length | `PROVISIONAL_MAX_GROUP_NAME_LENGTH = 50` | groups.service.ts `create` |
| §15 | taunt limits | 20/sender, 3/pair per rolling 24h → 429 RATE_LIMITED | taunts.service.ts `assertRateLimit` |
| §15 | invite code | 8 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789` | groups.service.ts `generateInviteCode` |
| §15 | admins / owner leaving | transfer to oldest active member; empty group deleted | groups.service.ts `leave` |
| §15 | friend rules | none (no limits, no request expiry); mutual request auto-accepts | friends.service.ts |
| §15 | blocks vs groups | blocked users stay visible in shared group member lists & rankings, but no feed, taunts, reactions, member views between them | friends.service.ts doc, activity/taunts/groups |
| §15 | AI taunt fallback | template `GOAL_WONT_DO_ITSELF` | `PROVISIONAL_AI_TAUNT_FALLBACK_TEMPLATE` |
| §15/§6 | anonymous aggregates | member goals view returns `overallPercent` over all active goals incl. private (null if nothing shared) | privacy.ts `filterGoalsForViewer` |
| §18 | weekly title display | latest WeeklyTitle of that group with createdAt within 7 days; only in group context (null in friends list / global feed) | social-graph.service.ts `publicUsers` |
| §19.5 | DONT_BELIEVE push | sends taunt-like push stored as Taunt, consumes taunt limits; silently skipped if not allowed | `PROVISIONAL_DONT_BELIEVE_SENDS_PUSH` |
| §16 | timezone / period boundaries | Monday–Sunday in `Group.timezone` | rankings.service.ts |
| §16 | mid-week join/leave | included if membership overlaps the week; their whole-week data counts | `PROVISIONAL_INCLUDE_PARTIAL_PERIOD_MEMBERS` |
| §16 | minimal completeness | screen time: every fully passed day of the week must be COMPLETE (today skipped) | `PROVISIONAL_MIN_SCREEN_TIME_COMPLETE_DAY_RATIO = 1.0` |
| §16 | ties | shared position (1,1,3) | `computeRanking` |
| §16/§6 | private goals in results | included as numbers, never named | `PROVISIONAL_INCLUDE_PRIVATE_GOALS_IN_RANKINGS` |
| §16 | COMPLETION with no goals | INCOMPLETE_DATA (no goals ≠ 100%) | rankings.ts `completionPercent` |
| §16 | IMPROVEMENT basis | completion %-points vs previous week; missing either week → INCOMPLETE_DATA | `PROVISIONAL_IMPROVEMENT_BASIS` |
| §12/§16 | XP vs ranking points | raw XP sum (XpLedgerEntry by dayKey in the week) | `PROVISIONAL_XP_RANKING_USES_RAW_XP` |
| §16/§13 | streak ranking | current global streak (not period-bound, not snapshotted) | `PROVISIONAL_STREAK_RANKING_USES_CURRENT_GLOBAL` |
| §16/§10 | different app sets / multi-device | each user's own distraction apps; day complete if any device complete; ms summed across devices | social-data.service.ts, rankings.ts `dayCompleteness` |
| §6 | SCREEN_TIME_LIMIT cycle score | completed flag only (1/0); `dataComplete=false` cycles skipped | rankings.ts `goalFractionInPeriod` |
| §6 | SUSPENDED goals | excluded from COMPLETION by current status (no status history available) | rankings.service.ts `completionMetrics` |
| §21 | moderation workflow | reports stored as OPEN only; duplicate open report by same user ignored | moderation.service.ts |

## Obszar: mobile-core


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

## Obszar: mobile-features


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
