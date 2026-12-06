# backend-social – provisional decisions (spec TODOs)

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
