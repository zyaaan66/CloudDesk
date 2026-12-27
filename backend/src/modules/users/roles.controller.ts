import { Body, Controller, Get, Inject, Param, Put } from '@nestjs/common';
import { ArrayUnique, IsArray, IsString } from 'class-validator';
import { asc, eq, inArray, sql } from 'drizzle-orm';
import { RequirePermissions } from '../../common/auth/decorators.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import { permissionRole, permissions, roles } from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';

class RolePermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions!: string[];
}

@Controller()
export class RolesController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
  ) {}

  private async loadRole(id: number) {
    const [role] = await this.db.select().from(roles).where(eq(roles.id, id));
    if (!role) throw notFound('Role');
    const rows = await this.db
      .select({ name: permissions.name })
      .from(permissionRole)
      .innerJoin(permissions, eq(permissions.id, permissionRole.permissionId))
      .where(eq(permissionRole.roleId, id))
      .orderBy(asc(permissions.name));
    return {
      id: role.id,
      name: role.name,
      display_name: role.displayName,
      description: role.description,
      permissions: rows.map((r) => r.name),
    };
  }

  @Get('roles')
  @RequirePermissions('roles.view')
  async list() {
    const all = await this.db
      .select({ id: roles.id })
      .from(roles)
      .orderBy(asc(roles.id));
    const data = await Promise.all(all.map((r) => this.loadRole(r.id)));
    return { message: 'Roles retrieved successfully.', data };
  }

  @Get('roles/:id')
  @RequirePermissions('roles.view')
  async show(@Param('id', ParseIdPipe) id: number) {
    return {
      message: 'Role retrieved successfully.',
      data: await this.loadRole(id),
    };
  }

  @Get('permissions')
  @RequirePermissions('roles.view')
  async permissionList() {
    const rows = await this.db
      .select()
      .from(permissions)
      .orderBy(asc(permissions.name));
    return {
      message: 'Permissions retrieved successfully.',
      data: rows.map((p) => ({
        id: p.id,
        name: p.name,
        module: p.module,
        description: p.description,
      })),
    };
  }

  @Put('roles/:id/permissions')
  @RequirePermissions('roles.manage')
  async setPermissions(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: RolePermissionsDto,
  ) {
    const before = await this.loadRole(id);
    if (before.name === 'super_admin') {
      throw conflict('The super admin role is fixed and cannot be changed.');
    }
    const wanted = await this.db
      .select()
      .from(permissions)
      .where(
        dto.permissions.length
          ? inArray(permissions.name, dto.permissions)
          : sql`false`,
      );
    if (wanted.length !== dto.permissions.length) {
      throw fieldError('permissions', 'One or more permissions are invalid.');
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(permissionRole).where(eq(permissionRole.roleId, id));
      if (wanted.length > 0) {
        await tx
          .insert(permissionRole)
          .values(wanted.map((p) => ({ roleId: id, permissionId: p.id })));
      }
      await this.audit.log(
        {
          action: 'role.permissions_changed',
          entityType: 'role',
          entityId: id,
          oldValues: { permissions: before.permissions },
          newValues: { permissions: dto.permissions.slice().sort() },
        },
        tx,
      );
    });
    return {
      message: 'Role permissions updated successfully.',
      data: await this.loadRole(id),
    };
  }
}
