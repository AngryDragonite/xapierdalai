import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { IsIanaTimeZone } from '../common/validators';
import { PROVISIONAL_USERNAME_RE } from '../users/users.constants';
import { PROVISIONAL_MIN_PASSWORD_LENGTH } from './auth.constants';

export class RegisterBody {
  @IsEmail() @MaxLength(254) email!: string;
  @IsString() @MinLength(PROVISIONAL_MIN_PASSWORD_LENGTH) @MaxLength(128) password!: string;
  @IsString() @Matches(PROVISIONAL_USERNAME_RE, { message: 'username must be 3-24 chars: letters, digits, _ or .' }) username!: string;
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
