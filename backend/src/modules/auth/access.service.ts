import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Executor } from '../../common/db/executor.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  permissionRole,
  permissions,
  roles,
  roleUser,
  users,
} from '../../database/schema.js';

@Injectable()
export class AccessService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async rolesOf(userId: number, executor?: Executor): Promise<string[]> {
    const rows = await (executor ?? this.db)
      .select({ name: roles.name })
      .from(roleUser)
      .innerJoin(roles, eq(roles.id, roleUser.roleId))
      .where(eq(roleUser.userId, userId));
    return rows.map((r) => r.name).sort();
  }

  async permissionsOf(userId: number, executor?: Executor): Promise<string[]> {
    const rows = await (executor ?? this.db)
      .selectDistinct({ name: permissions.name })
      .from(roleUser)
      .innerJoin(permissionRole, eq(permissionRole.roleId, roleUser.roleId))
      .innerJoin(permissions, eq(permissions.id, permissionRole.permissionId))
      .where(eq(roleUser.userId, userId));
    return rows.map((r) => r.name).sort();
  }

  /** Active, non-deleted users holding a permission through any role. */
  async usersWithPermission(
    permission: string,
    executor?: Executor,
  ): Promise<number[]> {
    const rows = await (executor ?? this.db)
      .selectDistinct({ id: users.id })
      .from(users)
      .innerJoin(roleUser, eq(roleUser.userId, users.id))
      .innerJoin(permissionRole, eq(permissionRole.roleId, roleUser.roleId))
      .innerJoin(permissions, eq(permissions.id, permissionRole.permissionId))
      .where(
        and(
          eq(permissions.name, permission),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      );
    return rows.map((r) => r.id);
  }

  async hasPermission(
    userId: number,
    permission: string,
    executor?: Executor,
  ): Promise<boolean> {
    const list = await this.usersWithPermission(permission, executor);
    return list.includes(userId);
  }

  /** Ids (of the given users) that hold the permission. */
  async filterByPermission(
    userIds: number[],
    permission: string,
    executor?: Executor,
  ): Promise<number[]> {
    if (userIds.length === 0) return [];
    const rows = await (executor ?? this.db)
      .selectDistinct({ id: roleUser.userId })
      .from(roleUser)
      .innerJoin(permissionRole, eq(permissionRole.roleId, roleUser.roleId))
      .innerJoin(permissions, eq(permissions.id, permissionRole.permissionId))
      .where(
        and(
          inArray(roleUser.userId, userIds),
          eq(permissions.name, permission),
        ),
      );
    return rows.map((r) => r.id);
  }

  async countUsersWithRole(
    roleName: string,
    executor?: Executor,
  ): Promise<number> {
    const [row] = await (executor ?? this.db)
      .select({ count: sql<number>`count(*)::int` })
      .from(roleUser)
      .innerJoin(roles, eq(roles.id, roleUser.roleId))
      .innerJoin(users, eq(users.id, roleUser.userId))
      .where(
        and(
          eq(roles.name, roleName),
          eq(users.isActive, true),
          isNull(users.deletedAt),
        ),
      );
    return row.count;
  }
}
