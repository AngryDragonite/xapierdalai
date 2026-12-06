# Requests from backend-social

## 1. Schema: membership history (rejoin) – `backend/prisma/schema.prisma`
`GroupMember` has PK `(groupId, userId)` → a user who leaves and rejoins gets a single interval
(`joinedAt` reset on rejoin), so rankings of OPEN weeks lose the earlier stint (closed weeks survive in
`RankingSnapshot`). Proposed:
```prisma
model GroupMembershipInterval {
  id       String    @id @default(uuid())
  groupId  String
  userId   String
  joinedAt DateTime
  leftAt   DateTime?
  @@index([groupId, userId])
}
```
Social would write one row per join and set `leftAt` on leave; rankings would use these intervals.

## 2. Shared types: member goal / screen-time responses – `shared/src/index.ts`
`GET /groups/:id/members/:userId/goals` and `/screen-time` have no DTO yet. Currently returned (defined in
`backend/src/social/privacy.ts`):
```ts
export type SharedGoalView =
  | { id: string; visibility: 'PERCENT_ONLY'; percent: number }
  | { id: string; visibility: 'FULL'; title: string; percent: number };
export interface MemberGoalsDto {
  userId: string;
  status: 'SHARED' | 'NOT_SHARED' | 'NO_GOALS';
  goals: SharedGoalView[];
  /** anonymous aggregate over all active goals incl. private; null when nothing shared */
  overallPercent: number | null;
}
export type MemberScreenTimeDto = { userId: string; from: string; to: string } & (
  | { status: 'NOT_SHARED' }
  | {
      status: 'SHARED';
      visibility: 'TOTALS_ONLY' | 'PER_APP';
      completeness: DataCompleteness;
      totalMs: number;
      days: { date: string; completeness: DataCompleteness; totalMs: number;
              apps?: { packageName: string; label: string; foregroundMs: number }[] }[];
    });
```
Please add to shared and to docs/API.md (Social section). Also note in API.md: `GET /feed` accepts optional `limit` (default 30, max 100).

## 3. backend-core: GoalVersion.snapshot format
Rankings read `snapshot.targetValue` (number) from the latest `GoalVersion` with `validFrom < periodEnd`,
falling back to `Goal.targetValue`. Please keep a top-level `targetValue` key in the snapshot JSON.
Also: please call `ActivityService.publish(userId, 'TASK_DONE' | 'LONG_GOAL_DONE', { percent }, goalId)` –
the goal title is looked up by social; never pass a title for a PRIVATE goal (it is stripped anyway).

## 4. backend-ai (FYI): DONT_BELIEVE for report humor
Count `Reaction` rows with `type = 'DONT_BELIEVE'` joined to `ActivityEvent.actorId` for the week. It is never
evidence of cheating (spec §19.5) and has no XP/ranking effect. DONT_BELIEVE pushes are stored as `Taunt`
rows with `templateKey = 'DONT_BELIEVE'` and `eventId`.
