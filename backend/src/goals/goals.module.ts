import { Module } from '@nestjs/common';
import { CyclesService } from './cycles.service';
import { GoalsController, RestDaysController } from './goals.controller';
import { GoalsService } from './goals.service';
import { ProgressService } from './progress.service';
import { RestDaysService } from './rest-days.service';

@Module({
  controllers: [GoalsController, RestDaysController],
  providers: [GoalsService, CyclesService, ProgressService, RestDaysService],
  exports: [GoalsService, CyclesService],
})
export class GoalsModule {}
