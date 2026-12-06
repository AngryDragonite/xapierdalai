# backend-social – notes

## Implemented (`backend/src/social/**`)
- **Friends/blocks** (`friends.service.ts`): request by username (mutual request auto-accepts), accept, remove/decline, block (removes friendship), unblock. Blocked → indistinguishable from "not found".
- **Groups** (`groups.service.ts`): create (owner, unambiguous invite code, retry on collision, tz = owner's), join by code (idempotent, limits), leave (`leftAt`, history kept; owner → oldest member / delete empty), list/detail, PATCH `muted`, member goals / screen time (privacy-filtered, completeness, never private details). `PublicUserDto` = username/avatar + level/rank via `GamificationService.getProfileStats` + weekly title (group context).
- **Privacy** (`privacy.ts`, pure): viewer relation, goal & screen-time visibility, feed payload whitelist, AI taunt facts, AI-output leak check. Stored vs. current visibility → stricter wins.
- **Activity** (`activity.service.ts`): `publish` (contract kept, never throws; captures goal visibility; PRIVATE → no title/percent/streak stored; title taken from Goal for FULL), feed (self+friends+co-members, muted groups excluded unless `groupId`, blocked excluded, cursor = last event id), reactions toggle. DONT_BELIEVE → taunt-like push via TauntsService, no gamification dependency at all.
- **Taunts** (`taunts.service.ts`): templates or AI (`AiService.generateTaunt` with privacy-filtered facts; null/too long/leaking → template). Checks: tauntsEnabled, blocks, friends-or-shared-group, group muted by target, rate limits (429 RATE_LIMITED). Push via `NotificationsService.sendPush`. List received, mark read.
- **Rankings** (`rankings.ts` pure + `rankings.service.ts`): COMPLETION, XP, STREAK, SCREEN_TIME, IMPROVEMENT; membership-interval filter; incomplete/not shared → position null (never #1); closed weeks frozen in `RankingSnapshot` (except STREAK).
- **Moderation** (`moderation.service.ts`): ContentReport with visibility check of the target.
- Errors are `HttpException({statusCode, code, message})` (`errors.ts`). Input validated manually in services (no dependency on a global ValidationPipe).

## How to test
`cd backend && npx jest src/social` – 74 tests (privacy matrix, ranking rules, mocked services).

## Known gaps
- Rejoin resets the single membership interval (schema request #1).
- Member-goals/screen-time response types not in shared yet (request #2).
- PublicUserDto: N calls to `getProfileStats` per list (fine for ≤20 members; batch API would help).
- Current-goal progress for member views is computed by social from cycles/checkpoints/progress (may differ slightly from GoalDto.progress computed by core).
- Ranking snapshot is written on the first read after a week closes (no cron). Reports (backend-ai) may call `RankingsService.get`/`compute` (exported).
- Feed: no per-group scoping of events (an event is visible to all friends/co-members of the actor).
