import { Global, Module } from '@nestjs/common';
import { AchievementsService } from './achievements.service';
import { AntiCheatService } from './anti-cheat.service';
import { GamificationController } from './gamification.controller';
import { GamificationScheduler } from './gamification.scheduler';
import { GamificationService } from './gamification.service';
import { StreakService } from './streak.service';

@Global()
@Module({
  controllers: [GamificationController],
  providers: [GamificationService, AchievementsService, StreakService, AntiCheatService, GamificationScheduler],
  exports: [GamificationService],
})
export class GamificationModule {}
