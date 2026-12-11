import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import type { AdminReportAction, ContentReportStatus, NotificationTrigger, UserRole } from '../shared';
import { PROVISIONAL_MIN_PASSWORD_LENGTH } from '../auth/auth.constants';
import { PROVISIONAL_USERNAME_RE } from '../users/users.constants';

export const NOTIFICATION_TRIGGERS: NotificationTrigger[] = [
  'RANDOM_REMINDER',
  'NO_PROGRESS',
  'DEADLINE_SOON',
  'LIMIT_EXCEEDED',
  'STATS_WORSENED',
  'STREAK_AT_RISK',
  'STREAK_LOST',
  'TASK_DONE',
  'DAY_PLAN_DONE',
  'LEVEL_UP',
  'OTHER',
];

export class AdminListQuery {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
}

export class AdminReportsQuery {
  @IsOptional() @IsIn(['OPEN', 'DISMISSED', 'ACTIONED', 'ALL']) status?: ContentReportStatus | 'ALL';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
}

export class AdminCreateUserBody {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Matches(PROVISIONAL_USERNAME_RE, { message: 'username must be 3-24 chars: letters, digits, _ or .' }) username!: string;
  @IsOptional() @IsString() @MinLength(PROVISIONAL_MIN_PASSWORD_LENGTH) @MaxLength(128) password?: string;
}

export class AdminBanBody {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class AdminRoleBody {
  @IsIn(['USER', 'ADMIN']) role!: UserRole;
}

export class AdminNotifyBody {
  @IsIn(['AI', 'CUSTOM']) mode!: 'AI' | 'CUSTOM';
  @IsOptional() @IsIn(NOTIFICATION_TRIGGERS) trigger?: NotificationTrigger;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) title?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(500) body?: string;
}

export class AdminGenerateReportBody {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) weekStart?: string;
}

export class AdminResolveReportBody {
  @IsIn(['DISMISS', 'REMOVE_CONTENT', 'WARN_USER', 'BAN_USER']) action!: AdminReportAction;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
