import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { CreateGoalDto, GoalStatus, GoalType, Period, RecurrenceDto, UpdateGoalDto, Visibility } from '../../shared';
import { PACKAGE_NAME_RE } from '../../common/validators';
import { PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL } from '../goals.constants';

export const GOAL_TYPES: GoalType[] = ['ONE_TIME', 'RECURRING', 'QUANTITATIVE', 'TIME_BASED', 'SCREEN_TIME_LIMIT'];
export const GOAL_STATUSES: GoalStatus[] = ['ACTIVE', 'COMPLETED', 'SUSPENDED', 'ARCHIVED'];
export const VISIBILITIES: Visibility[] = ['PRIVATE', 'PERCENT_ONLY', 'FULL'];
export const PERIODS: Period[] = ['DAY', 'WEEK', 'MONTH'];

export class RecurrenceBody implements RecurrenceDto {
  @IsIn(PERIODS) period!: Period;
  @IsInt() @Min(1) @Max(1000) timesPerPeriod!: number;
}

export class CheckpointInput {
  @IsString() @MinLength(1) @MaxLength(200) title!: string;
}

class GoalFieldsBody {
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsIn(VISIBILITIES) visibility?: Visibility;
  @IsOptional() @IsNumber({ allowNaN: false, allowInfinity: false }) @Min(0) @Max(1_000_000) targetValue?: number;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(30) unit?: string;
  @IsOptional() @IsDateString() deadline?: string;
  @IsOptional() @ValidateNested() @Type(() => RecurrenceBody) recurrence?: RecurrenceBody;
  @IsOptional() @IsArray() @ArrayMaxSize(6) @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true }) restWeekdays?: number[];
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) @Matches(PACKAGE_NAME_RE, { each: true, message: 'limitedPackages must be Android package names' })
  limitedPackages?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(PROVISIONAL_MAX_CHECKPOINTS_PER_GOAL) @ValidateNested({ each: true }) @Type(() => CheckpointInput)
  checkpoints?: CheckpointInput[];
}

export class CreateGoalBody extends GoalFieldsBody implements CreateGoalDto {
  @IsString() @MinLength(1) @MaxLength(120) title!: string;
  @IsIn(GOAL_TYPES) type!: GoalType;
}

export class UpdateGoalBody extends GoalFieldsBody implements UpdateGoalDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) title?: string;
  @IsOptional() @IsIn(GOAL_TYPES) type?: GoalType;
  @IsOptional() @IsIn(GOAL_STATUSES) status?: GoalStatus;
}

export class ListGoalsQuery {
  @IsOptional() @IsIn(GOAL_STATUSES) status?: GoalStatus;
}
