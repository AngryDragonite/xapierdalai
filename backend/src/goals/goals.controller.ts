import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { GoalCycleDto, GoalDto, ProgressEntryDto, ProgressResultDto } from '../shared';
import { CurrentUser, type AuthUser } from '../common/auth.decorators';
import { GoalsService } from './goals.service';
import { ProgressService } from './progress.service';
import { RestDaysService } from './rest-days.service';
import { CreateGoalBody, ListGoalsQuery, UpdateGoalBody } from './dto/goal.dto';
import { AddProgressBody, ProgressOpBody } from './dto/progress.dto';
import { RestDayBody, RestDayDeleteQuery, RestDayRangeQuery } from './dto/rest-day.dto';

class AddCheckpointBody {
  @IsString() @MinLength(1) @MaxLength(200) title!: string;
}

const uuid = new ParseUUIDPipe();

@Controller('goals')
export class GoalsController {
  constructor(
    private readonly goals: GoalsService,
    private readonly progress: ProgressService,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: ListGoalsQuery): Promise<GoalDto[]> {
    return this.goals.list(u.userId, q.status);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() body: CreateGoalBody): Promise<GoalDto> {
    return this.goals.create(u.userId, body);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string): Promise<GoalDto> {
    return this.goals.getOne(u.userId, id);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body() body: UpdateGoalBody): Promise<GoalDto> {
    return this.goals.update(u.userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string): Promise<void> {
    await this.goals.remove(u.userId, id);
  }

  @Get(':id/history')
  history(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string): Promise<{ entries: ProgressEntryDto[]; cycles: GoalCycleDto[] }> {
    return this.goals.history(u.userId, id);
  }

  @Post(':id/checkpoints')
  addCheckpoint(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body() body: AddCheckpointBody): Promise<GoalDto> {
    return this.goals.addCheckpoint(u.userId, id, body.title);
  }

  @Post(':id/checkpoints/:cid/complete')
  @HttpCode(200)
  completeCheckpoint(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Param('cid', uuid) cid: string, @Body() op: ProgressOpBody): Promise<ProgressResultDto> {
    return this.progress.completeCheckpoint(u.userId, id, cid, op);
  }

  @Post(':id/checkpoints/:cid/uncomplete')
  @HttpCode(200)
  uncompleteCheckpoint(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Param('cid', uuid) cid: string, @Body() op: ProgressOpBody): Promise<ProgressResultDto> {
    return this.progress.uncompleteCheckpoint(u.userId, id, cid, op);
  }

  @Post(':id/progress')
  @HttpCode(200)
  addProgress(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body() body: AddProgressBody): Promise<ProgressResultDto> {
    return this.progress.addProgress(u.userId, id, body);
  }

  @Post(':id/complete')
  @HttpCode(200)
  complete(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body() op: ProgressOpBody): Promise<ProgressResultDto> {
    return this.progress.completeGoal(u.userId, id, op);
  }

  @Post(':id/uncomplete')
  @HttpCode(200)
  uncomplete(@CurrentUser() u: AuthUser, @Param('id', uuid) id: string, @Body() op: ProgressOpBody): Promise<ProgressResultDto> {
    return this.progress.uncompleteGoal(u.userId, id, op);
  }
}

@Controller('rest-days')
export class RestDaysController {
  constructor(private readonly restDays: RestDaysService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: RestDayRangeQuery): Promise<{ date: string; goalId: string | null }[]> {
    return this.restDays.list(u.userId, q.from, q.to);
  }

  @Put()
  @HttpCode(204)
  async set(@CurrentUser() u: AuthUser, @Body() body: RestDayBody): Promise<void> {
    await this.restDays.set(u.userId, body.date, body.goalId);
  }

  @Delete()
  @HttpCode(204)
  async remove(@CurrentUser() u: AuthUser, @Query() q: RestDayDeleteQuery): Promise<void> {
    await this.restDays.remove(u.userId, q.date, q.goalId);
  }
}
