import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import type {
  AdminAuditEntryDto,
  AdminContentReportDto,
  AdminGenerateReportResultDto,
  AdminGoalDetailDto,
  AdminGroupListItemDto,
  AdminLegendaryResultDto,
  AdminNotifyResultDto,
  AdminPasswordResetEmailResultDto,
  AdminPasswordResetResultDto,
  AdminStatsDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
  GoalDto,
  MeDto,
} from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { UsersService } from '../users/users.service';
import { UpdateGoalBody } from '../goals/dto/goal.dto';
import { AdminGuard } from './admin.guard';
import { AdminService } from './admin.service';
import {
  AdminBanBody,
  AdminCreateUserBody,
  AdminGenerateReportBody,
  AdminListQuery,
  AdminNotifyBody,
  AdminReportsQuery,
  AdminResolveReportBody,
  AdminRoleBody,
} from './admin.dto';

/** Admin panel API (/api/admin/*). JWT (global guard) + ADMIN role (AdminGuard). Every mutation is audited. */
@Controller('admin')
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly users: UsersService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser): Promise<MeDto> {
    return this.users.getMe(user.userId);
  }

  @Get('stats')
  stats(): Promise<AdminStatsDto> {
    return this.admin.stats();
  }

  @Get('audit')
  audit(@Query() q: AdminListQuery): Promise<AdminAuditEntryDto[]> {
    return this.admin.auditLog(q.page);
  }

  // ── users
  @Get('users')
  listUsers(@Query() q: AdminListQuery): Promise<AdminUserListItemDto[]> {
    return this.admin.listUsers(q.q, q.page);
  }

  @Post('users')
  createUser(@CurrentUser() me: AuthUser, @Body() body: AdminCreateUserBody) {
    return this.admin.createUser(me.userId, body);
  }

  @Get('users/:id')
  getUser(@Param('id', ParseUUIDPipe) id: string): Promise<AdminUserDetailDto> {
    return this.admin.getUser(id);
  }

  @Post('users/:id/reset-password')
  @HttpCode(200)
  resetPassword(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminPasswordResetResultDto> {
    return this.admin.resetPassword(me.userId, id);
  }

  @Post('users/:id/password-reset-email')
  @HttpCode(200)
  sendPasswordResetEmail(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminPasswordResetEmailResultDto> {
    return this.admin.sendPasswordResetEmail(me.userId, id);
  }

  @Post('users/:id/ban')
  @HttpCode(200)
  ban(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdminBanBody): Promise<AdminUserDetailDto> {
    return this.admin.ban(me.userId, id, body.reason);
  }

  @Post('users/:id/unban')
  @HttpCode(200)
  unban(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminUserDetailDto> {
    return this.admin.unban(me.userId, id);
  }

  @Patch('users/:id/role')
  setRole(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdminRoleBody): Promise<AdminUserDetailDto> {
    return this.admin.setRole(me.userId, id, body.role);
  }

  @Delete('users/:id')
  @HttpCode(204)
  async deleteUser(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.admin.deleteUser(me.userId, id);
  }

  @Post('users/:id/notify')
  @HttpCode(200)
  notify(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdminNotifyBody): Promise<AdminNotifyResultDto> {
    return this.admin.notify(me.userId, id, body);
  }

  @Post('users/:id/legendary-praise')
  @HttpCode(200)
  legendary(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminLegendaryResultDto> {
    return this.admin.sendLegendary(me.userId, id);
  }

  // ── goals
  @Get('users/:id/goals')
  goals(@Param('id', ParseUUIDPipe) id: string): Promise<GoalDto[]> {
    return this.admin.listGoals(id);
  }

  @Get('users/:id/goals/:goalId')
  goal(@Param('id', ParseUUIDPipe) id: string, @Param('goalId', ParseUUIDPipe) goalId: string): Promise<AdminGoalDetailDto> {
    return this.admin.getGoal(id, goalId);
  }

  @Patch('users/:id/goals/:goalId')
  updateGoal(
    @CurrentUser() me: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('goalId', ParseUUIDPipe) goalId: string,
    @Body() body: UpdateGoalBody,
  ): Promise<GoalDto> {
    return this.admin.updateGoal(me.userId, id, goalId, body);
  }

  @Delete('users/:id/goals/:goalId')
  @HttpCode(204)
  async deleteGoal(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('goalId', ParseUUIDPipe) goalId: string): Promise<void> {
    await this.admin.deleteGoal(me.userId, id, goalId);
  }

  // ── groups
  @Get('groups')
  groups(@Query() q: AdminListQuery): Promise<AdminGroupListItemDto[]> {
    return this.admin.listGroups(q.q, q.page);
  }

  @Post('groups/:id/report')
  @HttpCode(200)
  generateReport(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdminGenerateReportBody): Promise<AdminGenerateReportResultDto> {
    return this.admin.generateReport(me.userId, id, body.weekStart);
  }

  // ── moderation
  @Get('reports')
  reports(@Query() q: AdminReportsQuery): Promise<AdminContentReportDto[]> {
    return this.admin.listReports(q.status, q.page);
  }

  @Post('reports/:id/resolve')
  @HttpCode(200)
  resolve(@CurrentUser() me: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: AdminResolveReportBody): Promise<AdminContentReportDto> {
    return this.admin.resolveReport(me.userId, id, body);
  }
}
