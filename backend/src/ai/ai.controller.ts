import { BadRequestException, Controller, Get, HttpCode, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, Public } from '../common/auth.decorators';
import type { AuthUser } from '../common/auth.decorators';
import { PERSONALITIES, type AiMessageDto, type Personality, type RoastLevel } from '../shared';
import { AiService } from './ai.service';

@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Get('messages')
  messages(@CurrentUser() user: AuthUser, @Query('limit') limit?: string): Promise<AiMessageDto[]> {
    const n = limit ? Number(limit) : 30;
    return this.ai.listMessages(user.userId, Number.isFinite(n) ? n : 30);
  }

  /** 200 AiMessageDto or 204 when there is nothing to comment on. */
  @Get('comment')
  async comment(@CurrentUser() user: AuthUser, @Query('kind') kind: string, @Res({ passthrough: true }) res: Response): Promise<AiMessageDto | undefined> {
    if (kind !== 'DASHBOARD_COMMENT' && kind !== 'SCREEN_TIME_COMMENT') {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'kind must be DASHBOARD_COMMENT or SCREEN_TIME_COMMENT' });
    }
    const msg = await this.ai.getComment(user.userId, kind);
    if (!msg) {
      res.status(204);
      return undefined;
    }
    return msg;
  }
}

@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly ai: AiService) {}

  @Public()
  @Get('sample-roast')
  @HttpCode(200)
  async sampleRoast(@Query('personality') personality: string, @Query('level') level: string): Promise<AiMessageDto> {
    const lvl = Number(level);
    if (!PERSONALITIES.includes(personality as Personality) || !Number.isInteger(lvl) || lvl < 1 || lvl > 5) {
      throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'personality must be GRANDMA|TRAINER|GENERAL and level 1..5' });
    }
    const dto = await this.ai.sampleRoast(personality as Personality, lvl as RoastLevel);
    if (!dto) throw new BadRequestException({ code: 'AI_UNAVAILABLE', message: 'Sample roast unavailable' });
    return dto;
  }
}
