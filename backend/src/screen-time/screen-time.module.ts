import { Module } from '@nestjs/common';
import { GoalsModule } from '../goals/goals.module';
import { ScreenTimeController } from './screen-time.controller';
import { ScreenTimeService } from './screen-time.service';

@Module({
  imports: [GoalsModule],
  controllers: [ScreenTimeController],
  providers: [ScreenTimeService],
  exports: [ScreenTimeService],
})
export class ScreenTimeModule {}
