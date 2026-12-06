# Requests from backend-ai

## Schema (integrator) – optional, MVP works without them
1. Persist pending notification triggers (now in-memory, lost on restart):
   `model NotificationPending { userId String; trigger String; dayKey String; facts Json; createdAt DateTime @default(now()); @@id([userId, trigger, dayKey]) }`
2. Index for budget counting: `@@index([userId, budgetDayKey, kind])` on `AiMessage`.
3. (FYI) `AiMessage.kind` also stores internal values `NOTIFICATION_SLOT` (planned slot, content '') and
   `NOTIFICATION_SENDING`. They are never returned by `/ai/messages`.

## backend-core
- `POST /me/device-tokens` → call `NotificationsService.registerDeviceToken(userId, token, platform)`.
- Goals/screen-time: report events with `NotificationsService.onUserEvent(userId, trigger, facts)`; put `goalId` in facts for
  goal events (rest-day check). Facts keys ending in `Id` are stripped before reaching the model; pass human data
  like `{ goalId, goalTitle, appLabel, usedMinutes, limitMinutes }`.
- Dashboard / screen-time summary: `AiService.getComment(userId, 'DASHBOARD_COMMENT' | 'SCREEN_TIME_COMMENT')`.
- `/me/export`: exclude AiMessage rows whose kind is `NOTIFICATION_SLOT`/`NOTIFICATION_SENDING`.

## backend-gamification
- Emit `LEVEL_UP`, `STREAK_AT_RISK`, `STREAK_LOST`, `DAY_PLAN_DONE` via `NotificationsService.onUserEvent`.

## backend-social
- `AiService.generateTaunt` returns `null` when AI is unavailable/output rejected → use a template then.
- `PublicUserDto.weeklyTitle`: read `WeeklyTitle` rows of the latest report published in the last 7 days
  (same rule as `ReportsService.currentTitles`); or inject `ReportsService` (exported by ReportsModule – not global).

## mobile-features
- Report reactions: allowed emojis `💀 😂 🔥 🤡 👏 🫡` (other values → 400 VALIDATION_FAILED).
- `GET /titles?groupId=` returns `{ groupId, periodStart, user: PublicUserDto, code, label }[]`.
- `GET /reports/:id/my-fragment` → 404 `FRAGMENT_NOT_FOUND` when the caller opted out of group roasts.
