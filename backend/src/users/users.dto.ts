import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { Personality, RoastLevel, RoastMode, ScreenTimeVisibility, UserSettingsDto } from '../shared';
import { IsIanaTimeZone } from '../common/validators';
import {
  PROVISIONAL_AVATAR_MAX_LENGTH,
  PROVISIONAL_MAX_DAILY_NOTIFICATION_BUDGET,
  PROVISIONAL_MAX_QUIET_HOUR_RANGES,
  PROVISIONAL_USERNAME_RE,
} from './users.constants';

export class UpdateProfileBody {
  @IsOptional() @IsString() @Matches(PROVISIONAL_USERNAME_RE, { message: 'username must be 3-24 chars: letters, digits, _ or .' })
  username?: string;

  @IsOptional() @IsString() @MaxLength(PROVISIONAL_AVATAR_MAX_LENGTH)
  avatar?: string;

  @IsOptional() @IsBoolean()
  onboardingCompleted?: boolean;
}

export class QuietHourBody {
  @IsInt() @Min(0) @Max(1440) startMinute!: number;
  @IsInt() @Min(0) @Max(1440) endMinute!: number;
}

export class UpdateSettingsBody implements Partial<UserSettingsDto> {
  @IsOptional() @IsIn(['GRANDMA', 'TRAINER', 'GENERAL']) personality?: Personality;
  @IsOptional() @IsInt() @Min(1) @Max(5) roastLevel?: RoastLevel;
  @IsOptional() @IsIn(['FIXED', 'DYNAMIC', 'RANDOM', 'CHAOS']) roastMode?: RoastMode;
  @IsOptional() @IsBoolean() notificationsEnabled?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(PROVISIONAL_MAX_DAILY_NOTIFICATION_BUDGET) dailyNotificationBudget?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1440) notificationWindowStart?: number;
  @IsOptional() @IsInt() @Min(0) @Max(1440) notificationWindowEnd?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(PROVISIONAL_MAX_QUIET_HOUR_RANGES) @ValidateNested({ each: true }) @Type(() => QuietHourBody)
  quietHours?: QuietHourBody[];
  @IsOptional() @IsBoolean() fakeAntiCheatEnabled?: boolean;
  @IsOptional() @IsBoolean() tauntsEnabled?: boolean;
  @IsOptional() @IsBoolean() groupRoastOptIn?: boolean;
  @IsOptional() @IsBoolean() trackingConsent?: boolean;
  @IsOptional() @IsIn(['PRIVATE', 'TOTALS_ONLY', 'PER_APP']) screenTimeVisibility?: ScreenTimeVisibility;
  @IsOptional() @IsIanaTimeZone() timezone?: string;
}

export class DeviceTokenBody {
  @IsString() @MaxLength(4096) token!: string;
  @IsIn(['android', 'ios']) platform!: string;
}
