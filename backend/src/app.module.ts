import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { CommonModule } from './common/common.module';
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { GoalsModule } from './goals/goals.module';
import { ScreenTimeModule } from './screen-time/screen-time.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { GamificationModule } from './gamification/gamification.module';
import { AiModule } from './ai/ai.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReportsModule } from './reports/reports.module';
import { SocialModule } from './social/social.module';
import { AdminModule } from './admin/admin.module';

/** Owned by integrator. Each feature module is owned by one agent – see docs/AGENTS.md. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    CommonModule,
    AuthModule,
    UsersModule,
    GoalsModule,
    ScreenTimeModule,
    DashboardModule,
    GamificationModule,
    AiModule,
    NotificationsModule,
    ReportsModule,
    SocialModule,
    AdminModule,
  ],
})
export class AppModule {}
