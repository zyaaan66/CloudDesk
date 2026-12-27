import { Controller, Get, Inject, Param, Query, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { and, asc, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/auth/decorators.js';
import {
  likePattern,
  offsetOf,
  paginated,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { notFound } from '../../common/http/errors.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { auditLogs, users } from '../../database/schema.js';

class AuditQueryDto extends PaginationQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) actor_id?: number;
  @IsOptional() @IsString() action?: string;
  @IsOptional() @IsString() entity_type?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) entity_id?: number;
  @IsOptional() @IsDateString() date_from?: string;
  @IsOptional() @IsDateString() date_to?: string;
}

const SORT = { created_at: auditLogs.createdAt, action: auditLogs.action };

function present(row: {
  log: typeof auditLogs.$inferSelect;
  actorName: string | null;
}) {
  const { log } = row;
  return {
    id: log.id,
    actor: log.actorId ? { id: log.actorId, name: row.actorName } : null,
    action: log.action,
    entity_type: log.entityType,
    entity_id: log.entityId,
    old_values: log.oldValues,
    new_values: log.newValues,
    ip_address: log.ipAddress,
    user_agent: log.userAgent,
    created_at: log.createdAt.toISOString(),
  };
}

@Controller('audit-logs')
@RequirePermissions('audit_logs.view')
export class AuditController {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  @Get()
  async list(@Query() q: AuditQueryDto, @Req() req: Request) {
    const where = and(
      q.actor_id ? eq(auditLogs.actorId, q.actor_id) : undefined,
      q.action ? eq(auditLogs.action, q.action) : undefined,
      q.entity_type ? eq(auditLogs.entityType, q.entity_type) : undefined,
      q.entity_id ? eq(auditLogs.entityId, q.entity_id) : undefined,
      q.date_from ? gte(auditLogs.createdAt, new Date(q.date_from)) : undefined,
      q.date_to ? lte(auditLogs.createdAt, new Date(q.date_to)) : undefined,
      q.search
        ? or(
            ilike(auditLogs.action, likePattern(q.search)),
            ilike(auditLogs.entityType, likePattern(q.search)),
          )
        : undefined,
    );
    const col = SORT[q.sort_by as keyof typeof SORT] ?? auditLogs.createdAt;
    const order = q.sort_direction === 'asc' ? asc(col) : desc(col);

    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ log: auditLogs, actorName: users.name })
        .from(auditLogs)
        .leftJoin(users, eq(users.id, auditLogs.actorId))
        .where(where)
        .orderBy(order, desc(auditLogs.id))
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(auditLogs)
        .where(where),
    ]);
    return paginated(
      req,
      'Audit logs retrieved successfully.',
      rows.map(present),
      total,
      q,
    );
  }

  @Get(':id')
  async show(@Param('id', ParseIdPipe) id: number) {
    const [row] = await this.db
      .select({ log: auditLogs, actorName: users.name })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .where(eq(auditLogs.id, id));
    if (!row) throw notFound('Audit log');
    return { message: 'Audit log retrieved successfully.', data: present(row) };
  }
}
