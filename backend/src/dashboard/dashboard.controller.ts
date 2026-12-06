import { Controller, Get } from '@nestjs/common';
import type { DashboardDto } from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  get(@CurrentUser() u: AuthUser): Promise<DashboardDto> {
    return this.dashboard.get(u.userId);
  }
}
