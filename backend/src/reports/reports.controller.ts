import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/auth.decorators';
import type { AuthUser } from '../common/auth.decorators';
import type { WeeklyReportDto } from '../shared';
import { ReportsService } from './reports.service';
import type { CurrentTitleDto } from './reports.service';

@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('reports')
  list(@CurrentUser() user: AuthUser, @Query('groupId') groupId?: string): Promise<WeeklyReportDto[]> {
    return this.reports.list(user.userId, groupId || undefined);
  }

  @Get('reports/:id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<WeeklyReportDto> {
    return this.reports.get(user.userId, id);
  }

  @Post('reports/:id/reactions')
  @HttpCode(204)
  async react(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: { emoji?: unknown }): Promise<void> {
    if (typeof body?.emoji !== 'string') throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'emoji is required' });
    await this.reports.react(user.userId, id, body.emoji);
  }

  @Get('reports/:id/my-fragment')
  myFragment(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<{ heading: string; body: string; title?: string }> {
    return this.reports.myFragment(user.userId, id);
  }

  @Get('titles')
  titles(@CurrentUser() user: AuthUser, @Query('groupId') groupId?: string): Promise<CurrentTitleDto[]> {
    return this.reports.titles(user.userId, groupId || undefined);
  }
}
