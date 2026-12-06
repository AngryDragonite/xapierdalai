# backend-gamification – provisional values / open spec decisions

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
