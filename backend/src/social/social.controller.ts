import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { CurrentUser } from '../common/auth.decorators';
import type { AuthUser } from '../common/auth.decorators';
import { FriendsService } from './friends.service';
import { GroupsService } from './groups.service';
import { ActivityService } from './activity.service';
import { TauntsService } from './taunts.service';
import type { SendTauntBody } from './taunts.service';
import { RankingsService } from './rankings.service';
import { ModerationService } from './moderation.service';

type Json = Record<string, unknown>;

@Controller()
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get('friends')
  list(@CurrentUser() u: AuthUser) {
    return this.friends.list(u.userId);
  }

  @Post('friends/requests')
  request(@CurrentUser() u: AuthUser, @Body() body: Json) {
    return this.friends.request(u.userId, body?.username);
  }

  @Post('friends/:userId/accept')
  accept(@CurrentUser() u: AuthUser, @Param('userId') userId: string) {
    return this.friends.accept(u.userId, userId);
  }

  @Delete('friends/:userId')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param('userId') userId: string) {
    await this.friends.remove(u.userId, userId);
  }

  @Post('blocks/:userId')
  @HttpCode(204)
  async block(@CurrentUser() u: AuthUser, @Param('userId') userId: string) {
    await this.friends.block(u.userId, userId);
  }

  @Delete('blocks/:userId')
  @HttpCode(204)
  async unblock(@CurrentUser() u: AuthUser, @Param('userId') userId: string) {
    await this.friends.unblock(u.userId, userId);
  }
}

@Controller('groups')
export class GroupsController {
  constructor(
    private readonly groups: GroupsService,
    private readonly rankings: RankingsService,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.groups.list(u.userId);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() body: Json) {
    return this.groups.create(u.userId, body?.name);
  }

  @Post('join')
  @HttpCode(200)
  join(@CurrentUser() u: AuthUser, @Body() body: Json) {
    return this.groups.join(u.userId, body?.inviteCode);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    return this.groups.get(u.userId, id);
  }

  @Post(':id/leave')
  @HttpCode(204)
  async leave(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.groups.leave(u.userId, id);
  }

  @Patch(':id/membership')
  membership(@CurrentUser() u: AuthUser, @Param('id') id: string, @Body() body: Json) {
    return this.groups.setMembership(u.userId, id, body ?? {});
  }

  @Get(':id/members/:userId/goals')
  memberGoals(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('userId') userId: string) {
    return this.groups.memberGoals(u.userId, id, userId);
  }

  @Get(':id/members/:userId/screen-time')
  memberScreenTime(@CurrentUser() u: AuthUser, @Param('id') id: string, @Param('userId') userId: string) {
    return this.groups.memberScreenTime(u.userId, id, userId);
  }

  @Get(':id/rankings')
  ranking(@CurrentUser() u: AuthUser, @Param('id') id: string, @Query('type') type?: string, @Query('periodStart') periodStart?: string) {
    return this.rankings.get(u.userId, id, type, periodStart);
  }
}

@Controller('feed')
export class FeedController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  feed(@CurrentUser() u: AuthUser, @Query('groupId') groupId?: string, @Query('cursor') cursor?: string, @Query('limit') limit?: string) {
    return this.activity.feed(u.userId, { groupId: groupId || undefined, cursor: cursor || undefined, limit: limit ? Number(limit) || undefined : undefined });
  }

  @Post(':eventId/reactions')
  @HttpCode(204)
  async react(@CurrentUser() u: AuthUser, @Param('eventId') eventId: string, @Body() body: Json) {
    await this.activity.toggleReaction(u.userId, eventId, body?.type);
  }
}

@Controller('taunts')
export class TauntsController {
  constructor(private readonly taunts: TauntsService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.taunts.listReceived(u.userId);
  }

  @Post()
  send(@CurrentUser() u: AuthUser, @Body() body: SendTauntBody) {
    return this.taunts.send(u.userId, body ?? {});
  }

  @Post(':id/read')
  @HttpCode(204)
  async read(@CurrentUser() u: AuthUser, @Param('id') id: string) {
    await this.taunts.markRead(u.userId, id);
  }
}

@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Post('reports')
  @HttpCode(204)
  async report(@CurrentUser() u: AuthUser, @Body() body: Json) {
    await this.moderation.report(u.userId, body ?? {});
  }
}
