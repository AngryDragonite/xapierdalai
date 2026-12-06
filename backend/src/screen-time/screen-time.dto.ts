import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { MonitoredAppDto, ScreenTimeUploadDto } from '../shared';
import { IsDateKey, PACKAGE_NAME_RE } from '../common/validators';
import { MAX_APPS_PER_UPLOAD } from './screen-time.constants';

const DAY_MS = 86_400_000;

export class MonitoredAppBody implements MonitoredAppDto {
  @IsString() @Matches(PACKAGE_NAME_RE) @MaxLength(255) packageName!: string;
  @IsString() @MinLength(1) @MaxLength(100) label!: string;
  @IsBoolean() countsAsDistraction!: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(1440) dailyLimitMinutes!: number | null;
}

export class UploadAppBody {
  @IsString() @Matches(PACKAGE_NAME_RE) @MaxLength(255) packageName!: string;
  @IsInt() @Min(0) @Max(DAY_MS * 2) foregroundMs!: number;
  @IsOptional() @IsInt() @Min(0) @Max(100_000) launches!: number | null;
  @IsInt() @Min(0) @Max(DAY_MS * 2) longestSessionMs!: number;
  @IsInt() @Min(0) @Max(DAY_MS * 2) nightMs!: number;
  /** length checked by validateUpload (so that the error is explicit) */
  @IsArray() @ArrayMaxSize(48) @IsInt({ each: true }) @Min(0, { each: true }) hourlyMs!: number[];
}

export class ScreenTimeUploadBody implements ScreenTimeUploadDto {
  @IsString() @MinLength(1) @MaxLength(128) deviceId!: string;
  @IsDateKey() date!: string;
  @IsBoolean() permissionGranted!: boolean;
  @IsDateString() collectedAt!: string;
  @IsBoolean() complete!: boolean;
  @IsArray() @ArrayMaxSize(MAX_APPS_PER_UPLOAD) @ValidateNested({ each: true }) @Type(() => UploadAppBody) apps!: UploadAppBody[];
}

export class SummaryQuery {
  @IsOptional() @IsIn(['DAY', 'WEEK', 'MONTH']) range?: 'DAY' | 'WEEK' | 'MONTH';
  @IsOptional() @IsDateKey() date?: string;
}
