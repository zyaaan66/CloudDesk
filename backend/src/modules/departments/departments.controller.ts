import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import type { Request } from 'express';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import {
  likePattern,
  offsetOf,
  paginated,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { departments, tickets, users } from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';

class DepartmentsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }): unknown =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsBoolean()
  is_active?: boolean;
}

class DepartmentDto {
  @IsString() @IsNotEmpty() @MaxLength(150) name!: string;
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,30}$/, {
    message: 'The code may only contain letters, numbers, - and _.',
  })
  code!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) manager_id?: number;
  @IsOptional() @IsBoolean() is_active?: boolean;
}

@Controller('departments')
export class DepartmentsController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
  ) {}

  private async present(id: number) {
    const [row] = await this.db
      .select({ d: departments, managerName: users.name })
      .from(departments)
      .leftJoin(users, eq(users.id, departments.managerId))
      .where(eq(departments.id, id));
    if (!row) throw notFound('Department');
    return this.shape(row.d, row.managerName);
  }

  private shape(
    d: typeof departments.$inferSelect,
    managerName: string | null,
  ) {
    return {
      id: d.id,
      name: d.name,
      code: d.code,
      description: d.description,
      manager: d.managerId ? { id: d.managerId, name: managerName } : null,
      is_active: d.isActive,
      created_at: d.createdAt.toISOString(),
      updated_at: d.updatedAt.toISOString(),
    };
  }

  private async validate(dto: DepartmentDto, exceptId?: number) {
    const code = dto.code.toUpperCase();
    const [dup] = await this.db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.code, code));
    if (dup && dup.id !== exceptId) {
      throw fieldError('code', 'The code has already been taken.');
    }
    if (dto.manager_id) {
      const [manager] = await this.db
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            eq(users.id, dto.manager_id),
            isNull(users.deletedAt),
            eq(users.isActive, true),
          ),
        );
      if (!manager)
        throw fieldError('manager_id', 'The selected manager is invalid.');
    }
    return code;
  }

  @Get()
  @RequirePermissions('departments.view')
  async list(@Query() q: DepartmentsQueryDto, @Req() req: Request) {
    const where = and(
      q.is_active !== undefined
        ? eq(departments.isActive, q.is_active)
        : undefined,
      q.search
        ? or(
            ilike(departments.name, likePattern(q.search)),
            ilike(departments.code, likePattern(q.search)),
          )
        : undefined,
    );
    const sortable = {
      name: departments.name,
      code: departments.code,
      created_at: departments.createdAt,
    } as const;
    const col =
      sortable[q.sort_by as keyof typeof sortable] ?? departments.name;
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ d: departments, managerName: users.name })
        .from(departments)
        .leftJoin(users, eq(users.id, departments.managerId))
        .where(where)
        .orderBy(
          q.sort_direction === 'desc' ? desc(col) : asc(col),
          asc(departments.id),
        )
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(departments)
        .where(where),
    ]);
    return paginated(
      req,
      'Departments retrieved successfully.',
      rows.map((r) => this.shape(r.d, r.managerName)),
      total,
      q,
    );
  }

  @Post()
  @RequirePermissions('departments.manage')
  async create(@Body() dto: DepartmentDto) {
    const code = await this.validate(dto);
    const [created] = await this.db
      .insert(departments)
      .values({
        name: dto.name.trim(),
        code,
        description: dto.description ?? null,
        managerId: dto.manager_id ?? null,
        isActive: dto.is_active ?? true,
      })
      .returning({ id: departments.id });
    await this.audit.log({
      action: 'department.created',
      entityType: 'department',
      entityId: created.id,
      newValues: dto,
    });
    return {
      message: 'Department created successfully.',
      data: await this.present(created.id),
    };
  }

  @Get(':id')
  @RequirePermissions('departments.view')
  async show(@Param('id', ParseIdPipe) id: number) {
    return {
      message: 'Department retrieved successfully.',
      data: await this.present(id),
    };
  }

  @Put(':id')
  @RequirePermissions('departments.manage')
  async update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: DepartmentDto,
  ) {
    const before = await this.present(id);
    const code = await this.validate(dto, id);
    await this.db
      .update(departments)
      .set({
        name: dto.name.trim(),
        code,
        description: dto.description ?? null,
        managerId: dto.manager_id ?? null,
        isActive: dto.is_active ?? true,
      })
      .where(eq(departments.id, id));
    const after = await this.present(id);
    await this.audit.log({
      action: 'department.updated',
      entityType: 'department',
      entityId: id,
      oldValues: before,
      newValues: after,
    });
    return { message: 'Department updated successfully.', data: after };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('departments.manage')
  async remove(@Param('id', ParseIdPipe) id: number) {
    const before = await this.present(id);
    const [usedByUsers] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(and(eq(users.departmentId, id), isNull(users.deletedAt)));
    const [usedByTickets] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(tickets)
      .where(eq(tickets.departmentId, id));
    if (usedByUsers.count > 0 || usedByTickets.count > 0) {
      throw conflict(
        'The department is still in use. Deactivate it instead of deleting it.',
      );
    }
    await this.db.delete(departments).where(eq(departments.id, id));
    await this.audit.log({
      action: 'department.deleted',
      entityType: 'department',
      entityId: id,
      oldValues: before,
    });
  }
}
