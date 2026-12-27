import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../common/http/pagination.js';

export const CONDITIONS = ['excellent', 'good', 'fair', 'poor'] as const;
export const SETTABLE_STATUSES = [
  'available',
  'maintenance',
  'damaged',
  'retired',
] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATE_MSG = 'The date must use the YYYY-MM-DD format.';

export class AssetsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['available', 'assigned', 'maintenance', 'damaged', 'retired'])
  status?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) category_id?: number;
  @IsOptional() @IsIn([...CONDITIONS]) condition?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) assigned_to?: number;
}

export class AssetDto {
  @IsString()
  @Matches(/^[A-Za-z0-9._/-]{1,50}$/, {
    message: 'The asset code may only contain letters, numbers and . _ / -',
  })
  asset_code!: string;
  @Type(() => Number) @IsInt() @Min(1) category_id!: number;
  @IsOptional() @IsString() @MaxLength(100) brand?: string;
  @IsOptional() @IsString() @MaxLength(150) model?: string;
  @IsOptional() @IsString() @MaxLength(150) serial_number?: string;
  @IsOptional()
  @Matches(DATE, { message: DATE_MSG })
  @IsDateString()
  purchase_date?: string;
  @IsOptional()
  @Matches(DATE, { message: DATE_MSG })
  @IsDateString()
  warranty_expiration?: string;
  @IsOptional() @IsIn([...CONDITIONS]) condition?: string;
  @IsOptional() @IsString() @MaxLength(200) location?: string;
  @IsOptional() @IsString() description?: string;
}

export class AssetStatusDto {
  @IsIn([...SETTABLE_STATUSES]) status!: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class AssignAssetDto {
  @Type(() => Number) @IsInt() @Min(1) user_id!: number;
  @IsOptional() @IsDateString() assigned_at?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class ReturnAssetDto {
  @IsOptional() @IsDateString() returned_at?: string;
  @IsIn([...CONDITIONS]) condition!: string;
  @IsOptional() @IsIn(['available', 'maintenance', 'damaged']) status?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class MaintenanceDto {
  @IsString() @IsNotEmpty() @MaxLength(50) maintenance_type!: string;
  @IsString() @IsNotEmpty() @MaxLength(5000) description!: string;
  @IsOptional()
  @IsNumberString(
    { no_symbols: false },
    { message: 'The cost must be a number.' },
  )
  cost?: string;
  @IsOptional() @IsDateString() started_at?: string;
  @IsOptional() @IsDateString() completed_at?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) performed_by?: number;
  @IsOptional() @IsIn([...CONDITIONS]) condition_after?: string;
}
