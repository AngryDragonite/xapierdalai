import { Module } from '@nestjs/common';
import { GoalsModule } from '../goals/goals.module';
import { ScreenTimeModule } from '../screen-time/screen-time.module';
import { UsersModule } from '../users/users.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';

@Module({
  imports: [UsersModule, GoalsModule, ScreenTimeModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
