import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import type { AuthResponseDto } from '../shared';
import { CurrentUser, Public, type AuthUser } from '../common/auth.decorators';
import { AuthService } from './auth.service';
import { LoginBody, RefreshBody, RegisterBody } from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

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
}
