import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/http/pagination.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const TIME_MSG = 'The time must use the HH:MM format (24 hours).';

export class PolicyPriorityDto {
  @Type(() => Number) @IsInt() @Min(1) priority_id!: number;
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(525600)
  response_target_minutes!: number;
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(525600)
  resolution_target_minutes!: number;
}

export class PolicyDto {
  @Type(() => Number) @IsInt() @Min(1) business_calendar_id!: number;
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsBoolean() is_active?: boolean;
  @IsOptional() @IsBoolean() is_default?: boolean;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PolicyPriorityDto)
  priorities!: PolicyPriorityDto[];
}

export class CalendarDayDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(7) day_of_week!: number;
  @IsBoolean() is_working_day!: boolean;
  @IsOptional() @Matches(TIME, { message: TIME_MSG }) start_time?:
    string | null;
  @IsOptional() @Matches(TIME, { message: TIME_MSG }) end_time?: string | null;
}

export class CalendarExceptionDto {
  @IsDateString(
    { strict: true },
    { message: 'The date must use the YYYY-MM-DD format.' },
  )
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'The date must use the YYYY-MM-DD format.',
  })
  exception_date!: string;
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsBoolean() is_working_day!: boolean;
  @IsOptional() @Matches(TIME, { message: TIME_MSG }) start_time?:
    string | null;
  @IsOptional() @Matches(TIME, { message: TIME_MSG }) end_time?: string | null;
}

export class CalendarDto {
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsString() @IsNotEmpty() @MaxLength(100) timezone!: string;
  @IsOptional() @IsBoolean() is_active?: boolean;
  @IsArray()
  @ArrayMinSize(7)
  @ArrayMaxSize(7)
  @ValidateNested({ each: true })
  @Type(() => CalendarDayDto)
  days!: CalendarDayDto[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => CalendarExceptionDto)
  exceptions?: CalendarExceptionDto[];
}

export class TrackingQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  breached?: boolean;
  @IsOptional() @IsDateString() date_from?: string;
  @IsOptional() @IsDateString() date_to?: string;
}
