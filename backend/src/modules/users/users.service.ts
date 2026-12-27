import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import type { Executor } from '../../common/db/executor.js';
import {
  conflict,
  fieldError,
  forbidden,
  notFound,
} from '../../common/http/errors.js';
import {
  likePattern,
  offsetOf,
  PaginationQueryDto,
} from '../../common/http/pagination.js';
import { hashPassword } from '../../common/security/password.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  assetAssignments,
  departments,
  roles,
  roleUser,
  ticketStatuses,
  tickets,
  users,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { AccessService } from '../auth/access.service.js';
import { AuthService } from '../auth/auth.service.js';

export interface UserListFilters extends PaginationQueryDto {
  department_id?: number;
  role?: string;
  is_active?: boolean;
}

type UserRow = typeof users.$inferSelect;

@Injectable()
export class UsersService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly auth: AuthService,
  ) {}

  private async present(
    rows: Array<{ user: UserRow; deptName: string | null }>,
  ) {
    const ids = rows.map((r) => r.user.id);
    const roleRows = ids.length
      ? await this.db
          .select({ userId: roleUser.userId, name: roles.name })
          .from(roleUser)
          .innerJoin(roles, eq(roles.id, roleUser.roleId))
          .where(inArray(roleUser.userId, ids))
      : [];
    return rows.map(({ user, deptName }) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      department: user.departmentId
        ? { id: user.departmentId, name: deptName }
        : null,
      roles: roleRows
        .filter((r) => r.userId === user.id)
        .map((r) => r.name)
        .sort(),
      is_active: user.isActive,
      last_login_at: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      created_at: user.createdAt.toISOString(),
      updated_at: user.updatedAt.toISOString(),
    }));
  }

  async list(q: UserListFilters) {
    const roleFilter = q.role
      ? sql`exists (select 1 from role_user ru join roles r on r.id = ru.role_id
          where ru.user_id = ${users.id} and r.name = ${q.role})`
      : undefined;
    const where = and(
      isNull(users.deletedAt),
      q.department_id ? eq(users.departmentId, q.department_id) : undefined,
      q.is_active !== undefined ? eq(users.isActive, q.is_active) : undefined,
      roleFilter,
      q.search
        ? or(
            ilike(users.name, likePattern(q.search)),
            ilike(users.email, likePattern(q.search)),
          )
        : undefined,
    );
    const sortable = {
      name: users.name,
      email: users.email,
      created_at: users.createdAt,
      last_login_at: users.lastLoginAt,
    } as const;
    const col = sortable[q.sort_by as keyof typeof sortable] ?? users.createdAt;
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({ user: users, deptName: departments.name })
        .from(users)
        .leftJoin(departments, eq(departments.id, users.departmentId))
        .where(where)
        .orderBy(
          q.sort_direction === 'asc' ? asc(col) : desc(col),
          asc(users.id),
        )
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(users)
        .where(where),
    ]);
    return { rows: await this.present(rows), total };
  }

  async get(id: number) {
    const [row] = await this.db
      .select({ user: users, deptName: departments.name })
      .from(users)
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .where(and(eq(users.id, id), isNull(users.deletedAt)));
    if (!row) throw notFound('User');
    return (await this.present([row]))[0];
  }

  private async assertDepartment(departmentId: number | null | undefined) {
    if (!departmentId) return;
    const [dept] = await this.db
      .select({ id: departments.id, isActive: departments.isActive })
      .from(departments)
      .where(eq(departments.id, departmentId));
    if (!dept)
      throw fieldError('department_id', 'The selected department is invalid.');
  }

  private async assertEmailFree(email: string, exceptId?: number) {
    const [existing] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email));
    if (existing && existing.id !== exceptId) {
      throw fieldError('email', 'The email has already been taken.');
    }
  }

  async create(
    actor: AuthUser,
    dto: {
      name: string;
      email: string;
      password: string;
      department_id?: number;
      role_ids?: number[];
      is_active?: boolean;
    },
  ) {
    const email = dto.email.trim().toLowerCase();
    await this.assertEmailFree(email);
    await this.assertDepartment(dto.department_id);
    if (dto.role_ids && !can(actor, 'users.assign_roles')) {
      throw forbidden('You are not allowed to assign roles.');
    }
    const passwordHash = await hashPassword(dto.password);

    const id = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({
          name: dto.name.trim(),
          email,
          passwordHash,
          departmentId: dto.department_id ?? null,
          isActive: dto.is_active ?? true,
        })
        .returning({ id: users.id });

      // No role supplied: the safe default is the least-privileged role.
      let roleIds = dto.role_ids;
      if (!roleIds || roleIds.length === 0) {
        const [employee] = await tx
          .select({ id: roles.id })
          .from(roles)
          .where(eq(roles.name, 'employee'));
        roleIds = employee ? [employee.id] : [];
      }
      await this.applyRoles(tx, actor, created.id, roleIds, true);
      await this.audit.log(
        {
          action: 'user.created',
          entityType: 'user',
          entityId: created.id,
          newValues: {
            name: dto.name,
            email,
            department_id: dto.department_id ?? null,
            role_ids: roleIds,
          },
        },
        tx,
      );
      return created.id;
    });
    return this.get(id);
  }

  async update(id: number, dto: { name?: string; email?: string }) {
    const current = await this.get(id);
    const patch: Partial<typeof users.$inferInsert> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();
      await this.assertEmailFree(email, id);
      patch.email = email;
    }
    if (Object.keys(patch).length > 0) {
      await this.db.update(users).set(patch).where(eq(users.id, id));
      await this.audit.log({
        action: 'user.updated',
        entityType: 'user',
        entityId: id,
        oldValues: { name: current.name, email: current.email },
        newValues: patch,
      });
    }
    return this.get(id);
  }

  async setStatus(actor: AuthUser, id: number, isActive: boolean) {
    const current = await this.get(id);
    if (!isActive && actor.id === id) {
      throw conflict('You cannot deactivate your own account.');
    }
    if (!isActive) await this.assertNotLastAdmin(id);
    await this.db.update(users).set({ isActive }).where(eq(users.id, id));
    if (!isActive) await this.auth.revokeUserSessions(id);
    await this.audit.log({
      action: isActive ? 'user.activated' : 'user.deactivated',
      entityType: 'user',
      entityId: id,
      oldValues: { is_active: current.is_active },
      newValues: { is_active: isActive },
    });
    return this.get(id);
  }

  async setDepartment(id: number, departmentId: number | null) {
    const current = await this.get(id);
    await this.assertDepartment(departmentId);
    await this.db.update(users).set({ departmentId }).where(eq(users.id, id));
    await this.audit.log({
      action: 'user.department_changed',
      entityType: 'user',
      entityId: id,
      oldValues: { department_id: current.department?.id ?? null },
      newValues: { department_id: departmentId },
    });
    return this.get(id);
  }

  async setRoles(actor: AuthUser, id: number, roleIds: number[]) {
    await this.get(id);
    if (actor.id === id) {
      throw conflict('You cannot change your own roles.');
    }
    await this.db.transaction(async (tx) => {
      await this.applyRoles(tx, actor, id, roleIds, false);
    });
    return this.get(id);
  }

  /** Replaces a user's roles, enforcing the super_admin safeguards. */
  private async applyRoles(
    tx: Executor,
    actor: AuthUser,
    userId: number,
    roleIds: number[],
    isNewUser: boolean,
  ) {
    const unique = [...new Set(roleIds)];
    const found = unique.length
      ? await tx.select().from(roles).where(inArray(roles.id, unique))
      : [];
    if (found.length !== unique.length) {
      throw fieldError('role_ids', 'One or more selected roles are invalid.');
    }
    const before = isNewUser ? [] : await this.access.rolesOf(userId, tx);
    const after = found.map((r) => r.name);
    const touchesSuperAdmin =
      before.includes('super_admin') !== after.includes('super_admin');
    if (touchesSuperAdmin && !actor.roles.includes('super_admin')) {
      throw forbidden(
        'Only a super admin can grant or revoke the super admin role.',
      );
    }

    await tx.delete(roleUser).where(eq(roleUser.userId, userId));
    if (unique.length > 0) {
      await tx
        .insert(roleUser)
        .values(unique.map((roleId) => ({ userId, roleId })));
    }
    if (before.includes('super_admin') && !after.includes('super_admin')) {
      if ((await this.access.countUsersWithRole('super_admin', tx)) === 0) {
        throw conflict('The system must keep at least one active super admin.');
      }
    }
    if (!isNewUser) {
      await this.audit.log(
        {
          action: 'user.roles_changed',
          entityType: 'user',
          entityId: userId,
          oldValues: { roles: before },
          newValues: { roles: after },
        },
        tx,
      );
    }
  }

  private async assertNotLastAdmin(userId: number) {
    const roleNames = await this.access.rolesOf(userId);
    if (
      roleNames.includes('super_admin') &&
      (await this.access.countUsersWithRole('super_admin')) <= 1
    ) {
      throw conflict('The system must keep at least one active super admin.');
    }
  }

  async remove(actor: AuthUser, id: number) {
    await this.get(id);
    if (actor.id === id) throw conflict('You cannot delete your own account.');
    await this.assertNotLastAdmin(id);

    const [openTickets] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(tickets)
      .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
      .where(
        and(
          eq(tickets.assigneeId, id),
          notInArray(ticketStatuses.code, ['closed', 'cancelled']),
          isNull(tickets.deletedAt),
        ),
      );
    const [assetsHeld] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(assetAssignments)
      .where(
        and(
          eq(assetAssignments.userId, id),
          isNull(assetAssignments.returnedAt),
        ),
      );
    if (openTickets.count > 0 || assetsHeld.count > 0) {
      throw conflict(
        'The user still has assigned tickets or assets. Reassign or return them first.',
      );
    }
    const [managed] = await this.db
      .select({ id: departments.id })
      .from(departments)
      .where(eq(departments.managerId, id));
    if (managed) {
      throw conflict(
        'The user is a department manager. Change the manager first.',
      );
    }

    await this.db
      .update(users)
      .set({ deletedAt: new Date(), isActive: false })
      .where(eq(users.id, id));
    await this.auth.revokeUserSessions(id);
    await this.audit.log({
      action: 'user.deleted',
      entityType: 'user',
      entityId: id,
    });
  }

  /** Technician directory with current workload. */
  async technicians() {
    const ids = await this.access.usersWithPermission('tickets.assignable');
    if (ids.length === 0) return [];
    const rows = await this.db
      .select({
        user: users,
        deptName: departments.name,
        openTickets: sql<number>`(
          select count(*)::int from tickets t
          join ticket_statuses s on s.id = t.status_id
          where t.assignee_id = ${users.id} and t.deleted_at is null
            and s.code in ('assigned','in_progress','pending'))`,
      })
      .from(users)
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .where(inArray(users.id, ids))
      .orderBy(asc(users.name));
    return rows.map((r) => ({
      id: r.user.id,
      name: r.user.name,
      email: r.user.email,
      department: r.user.departmentId
        ? { id: r.user.departmentId, name: r.deptName }
        : null,
      open_tickets: r.openTickets,
    }));
  }
}
