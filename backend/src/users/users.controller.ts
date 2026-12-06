import { Body, Controller, Delete, Get, HttpCode, Patch, Post } from '@nestjs/common';
import type { MeDto } from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { UsersService } from './users.service';
import { DeviceTokenBody, UpdateProfileBody, UpdateSettingsBody } from './users.dto';

@Controller('me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.users.getMe(user.userId);
  }

  @Patch('profile')
  updateProfile(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileBody): Promise<MeDto> {
    return this.users.updateProfile(user.userId, body);
  }

  @Patch('settings')
  updateSettings(@CurrentUser() user: AuthUser, @Body() body: UpdateSettingsBody): Promise<MeDto> {
    return this.users.updateSettings(user.userId, body);
  }

  @Post('device-tokens')
  @HttpCode(204)
  async registerDeviceToken(@CurrentUser() user: AuthUser, @Body() body: DeviceTokenBody): Promise<void> {
    await this.users.registerDeviceToken(user.userId, body.token, body.platform);
  }

  @Delete()
  @HttpCode(204)
  async deleteAccount(@CurrentUser() user: AuthUser): Promise<void> {
    await this.users.deleteAccount(user.userId);
  }

  @Get('export')
  export(@CurrentUser() user: AuthUser): Promise<Record<string, unknown>> {
    return this.users.exportData(user.userId);
  }
}
