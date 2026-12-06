import { Controller, DefaultValuePipe, Get, HttpCode, NotFoundException, ParseIntPipe, Post, Query } from '@nestjs/common';
import type { AchievementDto, LegendaryPraiseDto } from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { AchievementsService } from './achievements.service';
import { GamificationService } from './gamification.service';
import { StreakService } from './streak.service';

/** REST per docs/API.md "Gamification". All routes require JWT (global guard). */
@Controller('gamification')
export class GamificationController {
  constructor(
    private readonly gamification: GamificationService,
    private readonly achievements: AchievementsService,
    private readonly streaks: StreakService,
  ) {}

  @Get('achievements')
  async listAchievements(@CurrentUser() user: AuthUser): Promise<AchievementDto[]> {
    return this.achievements.list(user.userId);
  }

  /** 404 while locked – never leaks the text (spec §14). */
  @Get('legendary')
  async legendary(@CurrentUser() user: AuthUser): Promise<LegendaryPraiseDto> {
    const praise = await this.gamification.getLegendary(user.userId);
    if (!praise) throw new NotFoundException({ statusCode: 404, code: 'LEGENDARY_LOCKED', message: 'Legendary praise not unlocked' });
    return praise;
  }

  /** Praise sent by an admin and not yet shown in the app; null when nothing is waiting. */
  @Get('legendary/pending')
  async legendaryPending(@CurrentUser() user: AuthUser): Promise<{ praise: LegendaryPraiseDto | null }> {
    return { praise: await this.gamification.getPendingLegendary(user.userId) };
  }

  @Post('legendary/ack')
  @HttpCode(204)
  async legendaryAck(@CurrentUser() user: AuthUser): Promise<void> {
    await this.gamification.ackPendingLegendary(user.userId);
  }

  @Get('streaks')
  async listStreaks(@CurrentUser() user: AuthUser) {
    const [global, goals] = await Promise.all([this.streaks.getStreak(user.userId, null), this.streaks.listGoalStreaks(user.userId)]);
    return { global, goals };
  }

  @Get('xp-history')
  async xpHistory(@CurrentUser() user: AuthUser, @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number) {
    return this.gamification.getXpHistory(user.userId, Math.min(Math.max(limit, 1), 200));
  }
}
