import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { AuthResponseDto } from '../shared';
import { CurrentUser, Public, type AuthUser } from '../common/auth.decorators';
import { AuthService } from './auth.service';
import { PasswordResetService } from './password-reset.service';
import { LoginBody, PasswordResetConfirmBody, PasswordResetRequestBody, RefreshBody, RegisterBody } from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  @Public()
  @Post('register')
  register(@Body() body: RegisterBody): Promise<AuthResponseDto> {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginBody): Promise<AuthResponseDto> {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() body: RefreshBody): Promise<AuthResponseDto> {
    return this.auth.refresh(body.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentUser() user: AuthUser, @Body() body: RefreshBody): Promise<void> {
    await this.auth.logout(user.userId, body.refreshToken);
  }

  /** Always 204 – does not reveal whether the e-mail has an account. */
  @Public()
  @Post('password-reset/request')
  @HttpCode(204)
  async requestPasswordReset(@Body() body: PasswordResetRequestBody): Promise<void> {
    await this.passwordReset.request(body.email);
  }

  @Public()
  @Post('password-reset/confirm')
  @HttpCode(200)
  confirmPasswordReset(@Body() body: PasswordResetConfirmBody): Promise<AuthResponseDto> {
    return this.passwordReset.confirm(body);
  }
}
