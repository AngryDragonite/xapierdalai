# XapierdalAI – REST API contract (MVP 1.0)

Base path: `/api` (global prefix). JSON. All routes require `Authorization: Bearer <accessToken>` unless marked **public**.
Types referenced below come from `shared/src/index.ts`.

Errors always return `ApiErrorDto` `{ statusCode, code, message }` – `code` is a stable machine code
(e.g. `VALIDATION_FAILED`, `GOAL_NOT_FOUND`, `UNAUTHORIZED`, `FORBIDDEN`, `CONFLICT`, `RATE_LIMITED`).

Mutating progress endpoints are idempotent via `clientOpId` (UUID generated on device). Replays return the
original result with `duplicate: true`.

## Auth & account — owner: backend-core
| Method | Path | Body | Response |
|---|---|---|---|
| POST | /auth/register **public** | `RegisterRequestDto` `{email, password, username, age, gender}` – age < 16 → 400 `AGE_TOO_LOW`; gender `MALE`/`FEMALE`/`OTHER` | `AuthResponseDto` (`profile.age`, `profile.isMinor`, `profile.gender`) |
| POST | /auth/login **public** | `{email, password}` | `AuthResponseDto` |
| POST | /auth/refresh **public** | `{refreshToken}` | `AuthResponseDto` |
| POST | /auth/logout | `{refreshToken}` | 204 |
| POST | /auth/password-reset/request **public** | `PasswordResetRequestDto` `{email}` – 6-digit code by e-mail (max 3/h per account) | 204 (also for unknown e-mails) |
| POST | /auth/password-reset/confirm **public** | `PasswordResetConfirmDto` `{email, code, newPassword}` – wrong/expired → 400 `RESET_CODE_INVALID` (5 tries per code) | `AuthResponseDto` (all old sessions revoked) |
| GET | /me | – | `MeDto` |
| PATCH | /me/profile | `{username?, avatar?, onboardingCompleted?}` | `MeDto` |
| PATCH | /me/settings | `Partial<UserSettingsDto>` – < 18 lat i roastLevel > 2 → 400 `ROAST_LEVEL_MINOR` | `MeDto` |
| POST | /me/device-tokens | `{token, platform}` | 204 |
| DELETE | /me | – | 204 (deletes account + data, spec §21) |
| GET | /me/export | – | JSON of user data (TODO: format) |

## Onboarding — owner: backend-ai
| GET | /onboarding/sample-roast?personality=&level= **public** | – | `AiMessageDto` (fallback allowed) |

## Goals — owner: backend-core
| Method | Path | Body | Response |
|---|---|---|---|
| GET | /goals?status=ACTIVE\|COMPLETED\|SUSPENDED\|ARCHIVED | – | `GoalDto[]` |
| POST | /goals | `CreateGoalDto` | `GoalDto` |
| GET | /goals/:id | – | `GoalDto` |
| PATCH | /goals/:id | `UpdateGoalDto` | `GoalDto` (bumps version, writes GoalVersion) |
| DELETE | /goals/:id | – | 204 (soft delete) |
| GET | /goals/:id/history | – | `{ entries: ProgressEntryDto[], cycles: GoalCycleDto[] }` |
| POST | /goals/:id/checkpoints | `{title}` | `GoalDto` |
| POST | /goals/:id/checkpoints/:cid/complete | `ProgressOpDto` | `ProgressResultDto` |
| POST | /goals/:id/checkpoints/:cid/uncomplete | `ProgressOpDto` | `ProgressResultDto` |
| POST | /goals/:id/progress | `AddProgressDto` | `ProgressResultDto` |
| POST | /goals/:id/complete | `ProgressOpDto` | `ProgressResultDto` |
| POST | /goals/:id/uncomplete | `ProgressOpDto` | `ProgressResultDto` |
| GET | /rest-days?from=&to= | – | `{date, goalId|null}[]` |
| PUT | /rest-days | `{date, goalId?}` | 204 |
| DELETE | /rest-days?date=&goalId= | – | 204 |

## Dashboard — owner: backend-core
| GET | /dashboard | – | `DashboardDto` |

## Screen time — owner: backend-core
| GET | /screen-time/apps | – | `MonitoredAppDto[]` |
| PUT | /screen-time/apps | `MonitoredAppDto[]` | `MonitoredAppDto[]` |
| POST | /screen-time/upload | `ScreenTimeUploadDto` | `{ accepted: boolean, completeness: DataCompleteness }` |
| GET | /screen-time/summary?range=DAY\|WEEK\|MONTH&date= | – | `ScreenTimeSummaryDto` |

## Gamification — owner: backend-gamification
| GET | /gamification/achievements | – | `AchievementDto[]` |
| GET | /gamification/legendary | – | `LegendaryPraiseDto` or 404 if locked (never leaks text) |
| GET | /gamification/streaks | – | `{ global:{current,longest,history}, goals:{goalId,current,longest}[] }` |
| GET | /gamification/xp-history?limit= | – | `{amount, reason, createdAt}[]` |

## AI messages — owner: backend-ai
| GET | /ai/messages?limit= | – | `AiMessageDto[]` (notification history) |
| GET | /ai/comment?kind=DASHBOARD_COMMENT\|SCREEN_TIME_COMMENT | – | `AiMessageDto` or 204 |

## Social — owner: backend-social
| Method | Path | Body | Response |
|---|---|---|---|
| GET | /friends | – | `FriendDto[]` |
| POST | /friends/requests | `{username}` | `FriendDto` |
| POST | /friends/:userId/accept | – | `FriendDto` |
| DELETE | /friends/:userId | – | 204 |
| POST | /blocks/:userId | – | 204 |
| DELETE | /blocks/:userId | – | 204 |
| GET | /groups | – | `GroupDto[]` |
| POST | /groups | `{name}` | `GroupDto` |
| POST | /groups/join | `{inviteCode}` | `GroupDto` |
| GET | /groups/:id | – | `GroupDto` |
| POST | /groups/:id/leave | – | 204 |
| PATCH | /groups/:id/membership | `{muted?}` | `GroupDto` |
| GET | /groups/:id/members/:userId/goals | – | `MemberGoalsDto` |
| GET | /groups/:id/members/:userId/screen-time | – | `MemberScreenTimeDto` |
| GET | /groups/:id/rankings?type=&periodStart= | – | `RankingDto` |
| GET | /feed?groupId=&cursor=&limit= (default 30, max 100) | – | `{ items: ActivityEventDto[], nextCursor }` |
| POST | /feed/:eventId/reactions | `{type: ReactionType}` | 204 (toggle) |
| GET | /taunts | – | `TauntDto[]` (received) |
| POST | /taunts | `{toUserId, templateKey?, ai?: boolean, eventId?, groupId?}` | `TauntDto` |
| POST | /taunts/:id/read | – | 204 |
| POST | /moderation/reports | `CreateContentReportDto` | 204 |

## Weekly reports & titles — owner: backend-ai
| GET | /reports?groupId= | – | `WeeklyReportDto[]` |
| GET | /reports/:id | – | `WeeklyReportDto` |
| POST | /reports/:id/reactions | `{emoji}` | 204 (toggle) |
| GET | /reports/:id/my-fragment | – | `{ heading, body, title?: string }` – only the caller's own section, for image export |
| GET | /titles?groupId= | – | `WeeklyTitleDto[]` |
