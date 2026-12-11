import { Module } from '@nestjs/common';
import { ReportGeneratorService } from './report-generator.service';
import { ReportStatsService } from './report-stats.service';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

/** Weekly group roast reports + weekly titles (spec §17, §18). Owner: backend-ai. */
@Module({
  controllers: [ReportsController],
  providers: [ReportsService, ReportStatsService, ReportGeneratorService],
  exports: [ReportsService, ReportGeneratorService],
})
export class ReportsModule {}
