import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Request } from 'express';
import type { ControllerResponseEnvelope } from '../interceptors/transform-response.interceptor.js';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  per_page: number = 15;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @IsOptional()
  @IsString()
  sort_by?: string;

  @IsOptional()
  @IsIn(['asc', 'desc'])
  sort_direction: 'asc' | 'desc' = 'desc';
}

export function offsetOf(query: PaginationQueryDto): number {
  return (query.page - 1) * query.per_page;
}

/** Escapes % and _ so user input is matched literally by ILIKE. */
export function likePattern(term: string): string {
  return `%${term.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export function paginated<T>(
  req: Request,
  message: string,
  rows: T[],
  total: number,
  query: PaginationQueryDto,
): ControllerResponseEnvelope<T[]> {
  const lastPage = Math.max(1, Math.ceil(total / query.per_page));
  const path = `${req.protocol}://${req.get('host') ?? ''}${req.baseUrl}${req.path}`;
  const link = (page: number): string => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(req.query)) {
      if (key !== 'page' && typeof value === 'string') params.set(key, value);
    }
    params.set('page', String(page));
    return `${path}?${params.toString()}`;
  };
  return {
    message,
    data: rows,
    meta: {
      current_page: query.page,
      per_page: query.per_page,
      total,
      last_page: lastPage,
    },
    links: {
      first: link(1),
      last: link(lastPage),
      prev: query.page > 1 ? link(Math.min(query.page - 1, lastPage)) : null,
      next: query.page < lastPage ? link(query.page + 1) : null,
    },
  };
}
