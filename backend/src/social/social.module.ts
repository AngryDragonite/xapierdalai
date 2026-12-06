import { Global, Module } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { SocialGraphService } from './social-graph.service';
import { SocialDataService } from './social-data.service';
import { FriendsService } from './friends.service';
import { GroupsService } from './groups.service';
import { TauntsService } from './taunts.service';
import { RankingsService } from './rankings.service';
import { ModerationService } from './moderation.service';
import { FeedController, FriendsController, GroupsController, ModerationController, TauntsController } from './social.controller';

/** Global: ActivityService is injected by Goals/Gamification/Reports. Owner: backend-social. */
@Global()
@Module({
  controllers: [FriendsController, GroupsController, FeedController, TauntsController, ModerationController],
  providers: [ActivityService, SocialGraphService, SocialDataService, FriendsService, GroupsService, TauntsService, RankingsService, ModerationService],
  exports: [ActivityService, SocialGraphService, RankingsService],
})
export class SocialModule {}
