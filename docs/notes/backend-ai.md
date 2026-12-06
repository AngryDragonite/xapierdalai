# backend-ai – notes

## Implemented
- **AI providers** (`ai/providers`): `LlmProvider.complete`, `AnthropicProvider` (@anthropic-ai/sdk, timeout, refusal/max_tokens
  handling), `XaiProvider` (fetch, OpenAI-compatible, JSON mode). `LlmRegistry` picks provider/model per use case from env at
  call time, one retry on transient errors. Missing key → unavailable → fallback.
- **Personas & prompts** (`ai/personas`): style guides for GRANDMA/TRAINER/GENERAL, rules for levels 1–5, hard rules
  (behaviour only, no sensitive traits, facts-only, no sincere praise, Polish, short), user data in a delimited
  `<<<DATA_JSON … DATA_JSON>>>` block with injection guard.
- **Context builder** (`ai/context`): limited facts (goals ≤ 8 with progress/open checkpoints/deadlines/streaks, rest days
  excluded, today's screen time of distraction/limited apps + completeness, exceeded limits, level/rank/streak,
  last 3 own messages). Other users' names collected as forbidden strings.
- **Validator** (`ai/validation`): length, slurs, sensitive topics, profanity vs level (mild ≥2, strong ≥3), invented
  numbers, forbidden strings, prompt leaks; reports additionally forbid "cheater" words and private goal titles.
- **Fallbacks** (`ai/fallbacks.ts`): honest, number-free texts per personality × trigger group × level band.
- **AiService**: `generateText` (validate → one regeneration → fallback, never throws), `getComment` (cached),
  `sampleRoast` (no user data, cached), `generateTaunt` (min level, shared facts only), `listMessages`.
  Endpoints: `GET /ai/messages`, `GET /ai/comment` (204 when no data), `GET /onboarding/sample-roast` (@Public).
- **Notifications**: planner cron (5 min) creates jittered slot rows (AiMessage kind `NOTIFICATION_SLOT`) for the remaining
  daily budget inside the window minus quiet hours; at slot time picks highest-priority trigger (derived + pending) not yet
  used today, else RANDOM_REMINDER. Immediate events consume budget (cancel a planned slot), deduped per trigger per day,
  deferred during quiet hours, skipped on rest days. FCM via firebase-admin when `FIREBASE_SERVICE_ACCOUNT_PATH` is set
  (invalid tokens removed), otherwise logged. `sendPush` for social/reports (separate limit). `registerDeviceToken` upsert.
- **Weekly reports**: cron (10 min) creates one PENDING row per group/week (unique key), claims via conditional
  `updateMany` (PENDING/FAILED/expired GENERATING → GENERATING, attempts++), aggregates per-member stats, privacy filter,
  titles, REPORT model in JSON mode, validation + one regeneration, publishes via conditional GENERATING → PUBLISHED in a
  transaction with WeeklyTitle rows; only the winner pushes members (not muted) and publishes the activity once.
  Endpoints: `GET /reports`, `GET /reports/:id`, `POST /reports/:id/reactions`, `GET /reports/:id/my-fragment`, `GET /titles`.

## Provisional / stubbed
- All business values in `docs/todo/backend-ai.md`. Pending (low-priority) triggers and the social push counter are in
  memory (single instance). Individual (non-group) reports: not implemented. After max attempts a report stays FAILED.
- Roast modes other than FIXED not implemented. Moderation word lists are placeholders.

## How to test
`cd backend && npx jest src/ai src/notifications src/reports` – 7 suites, 114 tests, all mocked (no DB, no real API calls).

## Known gaps
- Dedupe of immediate events is per-process (per-user in-memory lock), not cross-instance.
- The invented-number check is a heuristic (numbers ≤ 10 always allowed; derived hours/percent forms).
- Sincere-praise detection is prompt-only (not validated).
