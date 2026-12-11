/**
 * XapierdalAI – shared contract between backend (NestJS) and mobile (React Native).
 *
 * SOURCE OF TRUTH lives in /shared/src. Backend and mobile get a generated copy
 * (backend/src/shared, mobile/src/shared) via `npm run sync:shared` – never edit the copies.
 *
 * Rules for changing this file: ADD fields/types freely, do NOT rename or remove existing ones
 * without coordinating, because the other side depends on them.
 */

// ───────────────────────── Personalities & roast levels (spec §7, §8)

export type Personality = 'GRANDMA' | 'TRAINER' | 'GENERAL';
export const PERSONALITIES: Personality[] = ['GRANDMA', 'TRAINER', 'GENERAL'];

/** 1 = delikatna uszczypliwość … 5 = totalna anihilacja. Always the user's MAX accepted level. */
export type RoastLevel = 1 | 2 | 3 | 4 | 5;
export const ROAST_LEVELS: RoastLevel[] = [1, 2, 3, 4, 5];

/** TODO(spec §8): only FIXED is implemented; other modes need business rules. */
export type RoastMode = 'FIXED' | 'DYNAMIC' | 'RANDOM' | 'CHAOS';

/** TODO(spec §4/§8): provisional defaults – see TODO.md */
export const PROVISIONAL_DEFAULTS = {
  personality: 'TRAINER' as Personality,
  roastLevel: 2 as RoastLevel,
  dailyNotificationBudget: 5,
  notificationWindow: { startMinute: 9 * 60, endMinute: 21 * 60 },
  fakeAntiCheatProbability: 0.15,
} as const;

// ───────────────────────── Users & settings (spec §4, §5.6, §21)

export type Visibility = 'PRIVATE' | 'PERCENT_ONLY' | 'FULL';
export type ScreenTimeVisibility = 'PRIVATE' | 'TOTALS_ONLY' | 'PER_APP';

export interface UserSettingsDto {
  personality: Personality;
  roastLevel: RoastLevel;
  roastMode: RoastMode;
  notificationsEnabled: boolean;
  dailyNotificationBudget: number;
  /** minutes from local midnight */
  notificationWindowStart: number;
  notificationWindowEnd: number;
  quietHours: { startMinute: number; endMinute: number }[];
  fakeAntiCheatEnabled: boolean;
  tauntsEnabled: boolean;
  groupRoastOptIn: boolean;
  trackingConsent: boolean;
  screenTimeVisibility: ScreenTimeVisibility;
  timezone: string;
}

export interface UserProfileDto {
  id: string;
  username: string;
  avatar: string | null;
  level: number;
  xp: number;
  xpForNextLevel: number;
  xpIntoLevel: number;
  rank: string;
  globalStreak: number;
  longestGlobalStreak: number;
  legendaryPraiseUnlocked: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
  /** age declared at registration + full years since; null for accounts created before age was asked */
  age: number | null;
  /** age < ADULT_AGE → censorship mode is forced on and roast level is capped at MINOR_MAX_ROAST_LEVEL */
  isMinor: boolean;
  /** grammatical gender used by the AI texts; null for accounts created before it was asked */
  gender: Gender | null;
}

export interface MeDto {
  profile: UserProfileDto;
  settings: UserSettingsDto;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  user: MeDto;
}

/** Age rules (decided 2026-12-08): accounts from 16; 16–17 get censorship mode forced on. */
export const MIN_REGISTRATION_AGE = 16;
export const ADULT_AGE = 18;
/** highest roast level available below ADULT_AGE */
export const MINOR_MAX_ROAST_LEVEL: RoastLevel = 2;

/** Only used for Polish grammatical forms in AI texts (zrobiłeś / zrobiłaś). OTHER = forms avoiding gender. */
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export const GENDERS: Gender[] = ['MALE', 'FEMALE', 'OTHER'];
export const GENDER_LABELS: Record<Gender, string> = { MALE: 'Mężczyzna', FEMALE: 'Kobieta', OTHER: 'Wolę nie podawać' };

export interface RegisterRequestDto {
  email: string;
  password: string;
  username: string;
  /** declared age in full years (only the number is asked, no birth date) */
  age: number;
  gender: Gender;
  timezone?: string;
}

/** Step 1: e-mail with a 6-digit code (always 204 – does not reveal whether the account exists). */
export interface PasswordResetRequestDto {
  email: string;
}

/** Step 2: code + new password → password changed, all sessions revoked, fresh tokens returned. */
export interface PasswordResetConfirmDto {
  email: string;
  code: string;
  newPassword: string;
}

// ───────────────────────── Goals (spec §6)

export type GoalType = 'ONE_TIME' | 'RECURRING' | 'QUANTITATIVE' | 'TIME_BASED' | 'SCREEN_TIME_LIMIT';
export type GoalStatus = 'ACTIVE' | 'COMPLETED' | 'SUSPENDED' | 'ARCHIVED';
export type Period = 'DAY' | 'WEEK' | 'MONTH';

export interface RecurrenceDto {
  period: Period;
  /** e.g. 3 for "3 razy w tygodniu" */
  timesPerPeriod: number;
}

export interface CheckpointDto {
  id: string;
  title: string;
  order: number;
  completedAt: string | null;
}

export interface GoalCycleDto {
  id: string;
  periodStart: string; // YYYY-MM-DD (user tz)
  periodEnd: string;
  target: number;
  achieved: number;
  completed: boolean;
}

export interface GoalDto {
  id: string;
  title: string;
  description: string | null;
  type: GoalType;
  status: GoalStatus;
  visibility: Visibility;
  targetValue: number | null;
  /** e.g. 'pages', 'km', 'tasks', 'minutes' */
  unit: string | null;
  deadline: string | null; // ISO date
  recurrence: RecurrenceDto | null;
  /** weekday numbers 0=Sun … 6=Sat on which goal is paused */
  restWeekdays: number[];
  /** SCREEN_TIME_LIMIT only: Android package names whose usage counts */
  limitedPackages: string[];
  checkpoints: CheckpointDto[];
  currentCycle: GoalCycleDto | null;
  /** 0..1 */
  progress: number;
  streak: { current: number; longest: number };
  version: number;
  createdAt: string;
}

export interface CreateGoalDto {
  title: string;
  description?: string;
  type: GoalType;
  visibility?: Visibility;
  targetValue?: number;
  unit?: string;
  deadline?: string;
  recurrence?: RecurrenceDto;
  restWeekdays?: number[];
  limitedPackages?: string[];
  checkpoints?: { title: string }[];
}
export type UpdateGoalDto = Partial<CreateGoalDto> & { status?: GoalStatus };

/** Every mutating progress call carries a client-generated UUID → idempotency (spec §19.2, §23). */
export interface ProgressOpDto {
  clientOpId: string;
  /** device-local timestamp – stored, validated, never trusted blindly */
  clientTimestamp: string;
}
export interface AddProgressDto extends ProgressOpDto {
  value: number; // units or minutes
}

export type ProgressEntryKind =
  | 'CHECKPOINT_DONE'
  | 'CHECKPOINT_UNDONE'
  | 'VALUE_ADDED'
  | 'GOAL_COMPLETED'
  | 'GOAL_UNCOMPLETED'
  | 'AUTO_SCREEN_TIME';

export interface ProgressEntryDto {
  id: string;
  kind: ProgressEntryKind;
  value: number | null;
  checkpointId: string | null;
  occurredAt: string;
  reverted: boolean;
}

/** Response to any progress mutation: updated goal + gamification side effects. */
export interface ProgressResultDto {
  goal: GoalDto;
  rewards: RewardsDto;
  /** true if this clientOpId was already processed – nothing changed */
  duplicate: boolean;
}

// ───────────────────────── Gamification (spec §12–14)

export interface RewardsDto {
  xpGained: number;
  /** true if daily XP cap limited the gain */
  xpCapped: boolean;
  leveledUp: boolean;
  newLevel: number | null;
  newRank: string | null;
  achievementsUnlocked: string[];
  legendaryPraise: LegendaryPraiseDto | null;
}

export interface AchievementDto {
  code: string;
  title: string;
  description: string;
  unlockedAt: string | null;
}

export interface LegendaryPraiseDto {
  unlockedAt: string;
  personality: Personality;
  message: string;
}

// ───────────────────────── Screen time (spec §10, §19.3)

export interface ScreenTimeUploadDto {
  deviceId: string;
  /** local date YYYY-MM-DD */
  date: string;
  permissionGranted: boolean;
  /** device clock at collection; backend compares with server time (anomaly) */
  collectedAt: string;
  /** true when the OS gave data for the whole day so far */
  complete: boolean;
  apps: {
    packageName: string;
    foregroundMs: number;
    /** null when not reliably derivable */
    launches: number | null;
    longestSessionMs: number;
    /** usage between 23:00–05:00 */
    nightMs: number;
    /** 24 values, ms per hour */
    hourlyMs: number[];
  }[];
}

export type DataCompleteness = 'COMPLETE' | 'PARTIAL' | 'MISSING' | 'NO_PERMISSION';

export interface ScreenTimeDayDto {
  date: string;
  completeness: DataCompleteness;
  totalMs: number;
  apps: { packageName: string; label: string; foregroundMs: number; launches: number | null; limitMinutes: number | null }[];
}

export interface ScreenTimeSummaryDto {
  range: 'DAY' | 'WEEK' | 'MONTH';
  from: string;
  to: string;
  totalMs: number;
  previousTotalMs: number | null;
  days: ScreenTimeDayDto[];
  completeness: DataCompleteness;
  exceededLimits: { packageName: string; label: string; usedMinutes: number; limitMinutes: number }[];
  aiComment: AiMessageDto | null;
}

export interface MonitoredAppDto {
  packageName: string;
  label: string;
  /** whether usage counts as distraction – spec: do not assume YouTube = procrastination */
  countsAsDistraction: boolean;
  dailyLimitMinutes: number | null;
}

/** TODO(spec §10): provisional default list. */
export const SUGGESTED_MONITORED_APPS: { packageName: string; label: string }[] = [
  { packageName: 'com.instagram.android', label: 'Instagram' },
  { packageName: 'com.facebook.katana', label: 'Facebook' },
  { packageName: 'com.zhiliaoapp.musically', label: 'TikTok' },
  { packageName: 'com.google.android.youtube', label: 'YouTube' },
  { packageName: 'com.reddit.frontpage', label: 'Reddit' },
  { packageName: 'com.snapchat.android', label: 'Snapchat' },
  { packageName: 'com.twitter.android', label: 'X' },
];

// ───────────────────────── AI messages & notifications (spec §9)

export type AiMessageKind = 'NOTIFICATION' | 'DASHBOARD_COMMENT' | 'SCREEN_TIME_COMMENT' | 'TAUNT' | 'ONBOARDING_SAMPLE';
export type NotificationTrigger =
  | 'RANDOM_REMINDER'
  | 'NO_PROGRESS'
  | 'DEADLINE_SOON'
  | 'LIMIT_EXCEEDED'
  | 'STATS_WORSENED'
  | 'STREAK_AT_RISK'
  | 'STREAK_LOST'
  | 'TASK_DONE'
  | 'DAY_PLAN_DONE'
  | 'LEVEL_UP'
  | 'OTHER';

export interface AiMessageDto {
  id: string;
  kind: AiMessageKind;
  trigger: NotificationTrigger | null;
  personality: Personality;
  roastLevel: RoastLevel;
  content: string;
  /** true = local fallback text, NOT an analysis of user data */
  isFallback: boolean;
  createdAt: string;
}

// ───────────────────────── Dashboard (spec §5.1)

export type CharacterMood = 'DISAPPOINTED' | 'NEUTRAL' | 'GRUDGING_RESPECT' | 'FURIOUS';

export interface DashboardDto {
  personality: Personality;
  mood: CharacterMood;
  lastComment: AiMessageDto | null;
  profile: UserProfileDto;
  todayPlanPercent: number; // 0..100
  todayItems: { goalId: string; title: string; checkpointId: string | null; done: boolean }[];
  upcomingDeadlines: { goalId: string; title: string; deadline: string }[];
  screenTimeToday: { totalMs: number; completeness: DataCompleteness } | null;
  exceededLimits: { packageName: string; label: string; usedMinutes: number; limitMinutes: number }[];
  newWeeklyReportId: string | null;
  isRestDay: boolean;
}

// ───────────────────────── Social (spec §15–16)

export interface PublicUserDto {
  id: string;
  username: string;
  avatar: string | null;
  level: number;
  rank: string;
  weeklyTitle: string | null;
}

export type FriendshipStatus = 'PENDING_OUT' | 'PENDING_IN' | 'FRIENDS';
export interface FriendDto {
  user: PublicUserDto;
  status: FriendshipStatus;
}

export interface GroupDto {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  members: (PublicUserDto & { role: 'OWNER' | 'MEMBER'; roastOptIn: boolean })[];
  muted: boolean;
}

export type ActivityType =
  | 'TASK_DONE'
  | 'LEVEL_UP'
  | 'STREAK_RECORD'
  | 'STREAK_LOST'
  | 'LONG_GOAL_DONE'
  | 'WEEKLY_REPORT'
  | 'ACHIEVEMENT';

export type ReactionType = 'RESPECT' | 'LOL' | 'DONT_BELIEVE';

export interface ActivityEventDto {
  id: string;
  actor: PublicUserDto;
  type: ActivityType;
  /** already filtered by visibility; goalTitle only if FULL visibility */
  payload: { goalTitle?: string; percent?: number; level?: number; rank?: string; streak?: number; reportId?: string; achievement?: string };
  reactions: { type: ReactionType; count: number; mine: boolean }[];
  createdAt: string;
}

/** Predefined taunt templates (spec §15). */
export const TAUNT_TEMPLATES: { key: string; text: string }[] = [
  { key: 'ALIVE', text: 'Halo, żyjesz?' },
  { key: 'GOAL_WONT_DO_ITSELF', text: 'Cel sam się nie zrobi.' },
  { key: 'NICE_PROGRESS', text: 'Piękny progres. Prawie go widać.' },
  { key: 'DONT_BELIEVE', text: 'Nie wierzę Ci.' },
  { key: 'SUS_PRODUCTIVE', text: 'Podejrzanie produktywny.' },
];

export interface TauntDto {
  id: string;
  from: PublicUserDto;
  text: string;
  aiGenerated: boolean;
  createdAt: string;
  readAt: string | null;
}

export type RankingType = 'COMPLETION' | 'XP' | 'STREAK' | 'SCREEN_TIME' | 'IMPROVEMENT';

export interface RankingEntryDto {
  user: PublicUserDto;
  position: number | null; // null = not ranked (incomplete data)
  score: number | null;
  /** shown instead of a score, never leaks private details */
  status: 'RANKED' | 'INCOMPLETE_DATA' | 'NOT_SHARED';
}

export interface RankingDto {
  groupId: string;
  type: RankingType;
  periodStart: string;
  periodEnd: string;
  entries: RankingEntryDto[];
}


// Member drill-down in groups (privacy-filtered by backend-social)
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
      days: {
        date: string;
        completeness: DataCompleteness;
        totalMs: number;
        apps?: { packageName: string; label: string; foregroundMs: number }[];
      }[];
    }
);

export interface WeeklyTitleDto {
  groupId: string;
  periodStart: string;
  user: PublicUserDto;
  code: WeeklyTitleCode;
  label: string;
}

// ───────────────────────── Weekly report & titles (spec §17–18)

export type WeeklyTitleCode =
  | 'BRAINROT_KING'
  | 'SCROLL_CEO'
  | 'EXCUSE_MINISTER'
  | 'META_EMPLOYEE'
  | 'GHOST'
  | 'NIGHT_SCROLLER'
  | 'EMPIRE_FALL'
  | 'REDEMPTION_ARC'
  | 'MACHINE'
  | 'DIGITAL_MONK';

export const WEEKLY_TITLE_LABELS: Record<WeeklyTitleCode, string> = {
  BRAINROT_KING: 'Król Brainrotu',
  SCROLL_CEO: 'Prezes Scrollingu',
  EXCUSE_MINISTER: 'Minister Wymówek',
  META_EMPLOYEE: 'Pracownik miesiąca Meta',
  GHOST: 'Duch tygodnia',
  NIGHT_SCROLLER: 'Nocny Scrollownik',
  EMPIRE_FALL: 'Upadek imperium',
  REDEMPTION_ARC: 'Redemption Arc',
  MACHINE: 'Maszyna',
  DIGITAL_MONK: 'Cyfrowy Mnich',
};

export interface WeeklyReportSectionDto {
  /** userId the section is about; null = group-wide section */
  userId: string | null;
  heading: string;
  body: string;
}

export interface WeeklyReportDto {
  id: string;
  groupId: string | null;
  groupName: string | null;
  periodStart: string;
  periodEnd: string;
  status: 'PENDING' | 'GENERATING' | 'PUBLISHED' | 'FAILED';
  intro: string;
  sections: WeeklyReportSectionDto[];
  summary: string;
  titles: { user: PublicUserDto; code: WeeklyTitleCode; label: string }[];
  reactions: { emoji: string; count: number; mine: boolean }[];
  publishedAt: string | null;
}

// ───────────────────────── Moderation (spec §21)

export type ContentReportTarget = 'AI_MESSAGE' | 'TAUNT' | 'WEEKLY_REPORT' | 'USER';
export interface CreateContentReportDto {
  targetType: ContentReportTarget;
  targetId: string;
  reason: string;
}

// ───────────────────────── Errors

export interface ApiErrorDto {
  statusCode: number;
  /** stable machine code, e.g. GOAL_NOT_FOUND, VALIDATION_FAILED */
  code: string;
  /** clear technical message – UI adds humor on top, never instead (spec §20) */
  message: string;
}

// ───────────────────────── Admin panel (/api/admin/*, role ADMIN)

export type UserRole = 'USER' | 'ADMIN';

export interface AdminUserListItemDto {
  id: string;
  email: string;
  username: string;
  avatar: string | null;
  role: UserRole;
  level: number;
  xp: number;
  createdAt: string;
  bannedAt: string | null;
  deletedAt: string | null;
  onboardingCompleted: boolean;
  activeGoals: number;
  devices: number;
}

export interface AdminUserDetailDto extends AdminUserListItemDto {
  bannedReason: string | null;
  settings: UserSettingsDto | null;
  legendaryPraiseAt: string | null;
  groups: { id: string; name: string; role: string }[];
  openReportsAgainst: number;
  /** null = account created before age was asked */
  age: number | null;
  isMinor: boolean;
  gender: Gender | null;
}

export interface AdminPasswordResetEmailResultDto {
  /** address the reset code was sent to */
  sentTo: string;
}

export interface AdminCreateUserDto {
  email: string;
  username: string;
  /** omitted → a random temporary password is generated and returned once */
  password?: string;
}

export interface AdminPasswordResetResultDto {
  /** shown to the admin once; all sessions of the user are revoked */
  temporaryPassword: string;
}

export interface AdminProgressEntryDto {
  id: string;
  kind: ProgressEntryKind;
  value: number | null;
  checkpointId: string | null;
  occurredAt: string;
  revertedAt: string | null;
}

export interface AdminGoalDetailDto {
  goal: GoalDto;
  recentProgress: AdminProgressEntryDto[];
}

export type AdminNotifyDto =
  | { mode: 'AI'; trigger: NotificationTrigger }
  | { mode: 'CUSTOM'; title: string; body: string };

export interface AdminNotifyResultDto {
  title: string;
  body: string;
  /** devices that accepted the push (0 = no device token or Firebase not configured) */
  delivered: number;
  devices: number;
  isFallback: boolean;
}

export interface AdminLegendaryResultDto {
  personality: Personality;
  message: string;
  delivered: number;
}

export interface AdminGroupListItemDto {
  id: string;
  name: string;
  ownerId: string;
  ownerUsername: string | null;
  members: number;
  createdAt: string;
  lastReport: { id: string; periodStart: string; status: string; publishedAt: string | null } | null;
}

export interface AdminGenerateReportDto {
  /** Monday YYYY-MM-DD; default: the current week (so far) */
  weekStart?: string;
}

export interface AdminGenerateReportResultDto {
  reportId: string;
  weekStart: string;
  result: 'PUBLISHED' | 'SKIPPED' | 'FAILED' | 'NO_MEMBERS';
  status: string;
}

export type ContentReportStatus = 'OPEN' | 'DISMISSED' | 'ACTIONED';

export interface AdminContentReportDto {
  id: string;
  targetType: ContentReportTarget;
  targetId: string;
  reason: string;
  status: ContentReportStatus;
  createdAt: string;
  reporter: { id: string; username: string } | null;
  /** user responsible for the content (taunt author, AI message recipient, reported user…) */
  subjectUser: { id: string; username: string } | null;
  /** text of the reported content for review (null when deleted) */
  content: string | null;
  contentMeta: Record<string, string | number | boolean | null>;
  resolution: string | null;
  resolvedAt: string | null;
}

export type AdminReportAction = 'DISMISS' | 'REMOVE_CONTENT' | 'WARN_USER' | 'BAN_USER';

export interface AdminResolveReportDto {
  action: AdminReportAction;
  /** WARN_USER: push text; BAN_USER: ban reason */
  note?: string;
}

export interface AdminAuditEntryDto {
  id: string;
  adminId: string;
  adminUsername: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  details: unknown;
  createdAt: string;
}

export interface AdminStatsDto {
  users: number;
  activeUsers7d: number;
  bannedUsers: number;
  groups: number;
  openReports: number;
  goals: number;
}
