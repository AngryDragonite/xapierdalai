import { IsOptional, IsUUID } from 'class-validator';
import { IsDateKey } from '../../common/validators';

export class RestDayBody {
  @IsDateKey() date!: string;
  @IsOptional() @IsUUID() goalId?: string;
}

export class RestDayRangeQuery {
  @IsDateKey() from!: string;
  @IsDateKey() to!: string;
}

export class RestDayDeleteQuery {
  @IsDateKey() date!: string;
  @IsOptional() @IsUUID() goalId?: string;
}
