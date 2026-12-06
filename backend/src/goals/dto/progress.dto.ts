import { IsDateString, IsNumber, IsString, MaxLength, MinLength } from 'class-validator';
import type { AddProgressDto, ProgressOpDto } from '../../shared';

export class ProgressOpBody implements ProgressOpDto {
  /** client-generated UUID (any opaque id 8..64 chars accepted) */
  @IsString() @MinLength(8) @MaxLength(64) clientOpId!: string;
  @IsDateString() clientTimestamp!: string;
}

export class AddProgressBody extends ProgressOpBody implements AddProgressDto {
  @IsNumber({ allowNaN: false, allowInfinity: false }) value!: number;
}
