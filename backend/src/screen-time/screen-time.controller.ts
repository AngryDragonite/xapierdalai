import { Body, Controller, Get, HttpCode, ParseArrayPipe, Post, Put, Query } from '@nestjs/common';
import type { DataCompleteness, MonitoredAppDto, ScreenTimeSummaryDto } from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { VALIDATION_PIPE_OPTIONS } from '../common/validation';
import { ScreenTimeService } from './screen-time.service';
import { MonitoredAppBody, ScreenTimeUploadBody, SummaryQuery } from './screen-time.dto';

@Controller('screen-time')
export class ScreenTimeController {
  constructor(private readonly screenTime: ScreenTimeService) {}

  @Get('apps')
  getApps(@CurrentUser() u: AuthUser): Promise<MonitoredAppDto[]> {
    return this.screenTime.getApps(u.userId);
  }

  @Put('apps')
  putApps(
    @CurrentUser() u: AuthUser,
    @Body(new ParseArrayPipe({ items: MonitoredAppBody, ...VALIDATION_PIPE_OPTIONS })) apps: MonitoredAppBody[],
  ): Promise<MonitoredAppDto[]> {
    return this.screenTime.putApps(u.userId, apps);
  }

  @Post('upload')
  @HttpCode(200)
  upload(@CurrentUser() u: AuthUser, @Body() body: ScreenTimeUploadBody): Promise<{ accepted: boolean; completeness: DataCompleteness }> {
    return this.screenTime.upload(u.userId, body);
  }

  @Get('summary')
  summary(@CurrentUser() u: AuthUser, @Query() q: SummaryQuery): Promise<ScreenTimeSummaryDto> {
    return this.screenTime.summary(u.userId, q.range ?? 'DAY', q.date);
  }
}
