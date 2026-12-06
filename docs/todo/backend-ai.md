# backend-ai – provisional values / undecided rules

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
