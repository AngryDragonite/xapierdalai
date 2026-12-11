import { IsEmail, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { GENDERS, type Gender } from '../shared';
import { IsIanaTimeZone } from '../common/validators';
import { PROVISIONAL_USERNAME_RE } from '../users/users.constants';
import { PROVISIONAL_MIN_PASSWORD_LENGTH } from './auth.constants';

export class RegisterBody {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(PROVISIONAL_MIN_PASSWORD_LENGTH) @MaxLength(128) password!: string;
  @IsString() @Matches(PROVISIONAL_USERNAME_RE, { message: 'username must be 3-24 chars: letters, digits, _ or .' }) username!: string;
  /** declared age in full years; < MIN_REGISTRATION_AGE is refused in the service (AGE_TOO_LOW) */
  @IsInt() @Min(1) @Max(120) age!: number;
  /** grammatical gender for AI texts */
  @IsIn(GENDERS) gender!: Gender;
  /** optional device timezone so cycles are right from day one */
  @IsOptional() @IsIanaTimeZone() timezone?: string;
}

export class LoginBody {
  @IsEmail() email!: string;
  @IsString() @MaxLength(128) password!: string;
}

export class RefreshBody {
  @IsString() @MinLength(20) @MaxLength(256) refreshToken!: string;
}

export class PasswordResetRequestBody {
  @IsEmail() @MaxLength(254) email!: string;
}

export class PasswordResetConfirmBody {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @Matches(/^\d{6}$/, { message: 'code must be 6 digits' }) code!: string;
  @IsString() @MinLength(PROVISIONAL_MIN_PASSWORD_LENGTH) @MaxLength(128) newPassword!: string;
}
