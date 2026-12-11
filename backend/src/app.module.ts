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
import { MailModule } from './mail/mail.module';

/** Scripts (e.g. scripts/demo/ai-samples.ts) set DISABLE_SCHEDULER=1 so crons don't run twice next to the dev server. */
const scheduler = process.env.DISABLE_SCHEDULER === '1' ? [] : [ScheduleModule.forRoot()];

/** Owned by integrator. Each feature module is owned by one agent – see docs/AGENTS.md. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ...scheduler,
    CommonModule,
    MailModule,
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
