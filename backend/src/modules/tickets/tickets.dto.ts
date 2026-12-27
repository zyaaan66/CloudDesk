import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/http/pagination.js';

const toBool = ({ value }: { value: unknown }) =>
  value === 'true' || value === true
    ? true
    : value === 'false' || value === false
      ? false
      : value;

export class ListTicketsQuery extends PaginationQueryDto {
  @IsOptional()
  @IsIn([
    'open',
    'assigned',
    'in_progress',
    'pending',
    'resolved',
    'closed',
    'cancelled',
  ])
  status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) priority_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) category_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) assignee_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) requester_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) asset_id?: number;
  @IsOptional() @Transform(toBool) @IsBoolean() unassigned?: boolean;
  /** Only tickets whose SLA has been breached. */
  @IsOptional() @Transform(toBool) @IsBoolean() overdue?: boolean;
  @IsOptional() @IsDateString() date_from?: string;
  @IsOptional() @IsDateString() date_to?: string;
}

export class CreateTicketDto {
  @IsString() @IsNotEmpty() @MaxLength(200) title!: string;
  @IsString() @IsNotEmpty() @MaxLength(10000) description!: string;
  @Type(() => Number) @IsInt() @Min(1) category_id!: number;
  @Type(() => Number) @IsInt() @Min(1) priority_id!: number;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  asset_id?: number | null;
  /** Staff only: create on behalf of another user. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) requester_id?: number;
  /** Staff only. Defaults to the requester's department. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) department_id?: number;
}

export class UpdateTicketDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(200) title?: string;
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) category_id?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) priority_id?: number;
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  asset_id?: number | null;
}

export class ChangeStatusDto {
  @IsIn(['in_progress', 'pending']) status!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
  @IsOptional() @IsBoolean() pause_sla?: boolean;
}

export class AssignTicketDto {
  @Type(() => Number) @IsInt() @Min(1) technician_id!: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class UnassignTicketDto {
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ResolveTicketDto {
  @IsString() @IsNotEmpty() @MaxLength(5000) resolution_summary!: string;
}

export class CloseTicketDto {
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class ReasonDto {
  @IsString() @IsNotEmpty() @MaxLength(1000) reason!: string;
}

export class CommentDto {
  @IsString() @IsNotEmpty() @MaxLength(10000) body!: string;
  @IsOptional() @IsIn(['public', 'internal']) visibility?:
    'public' | 'internal';
}
