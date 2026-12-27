import { Inject, Injectable } from '@nestjs/common';
import {
  and,
  asc,
  desc,
  eq,
  gte,
  ilike,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
  SQL,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import type { Executor } from '../../common/db/executor.js';
import {
  conflict,
  fieldError,
  forbidden,
  notFound,
} from '../../common/http/errors.js';
import { likePattern, offsetOf } from '../../common/http/pagination.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  assetAssignments,
  assets,
  departments,
  slaTracking,
  ticketAssignments,
  ticketCategories,
  ticketComments,
  ticketCounters,
  ticketHistories,
  ticketPriorities,
  ticketStatuses,
  tickets,
  users,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { AccessService } from '../auth/access.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { SlaService, SlaView } from '../sla/sla.service.js';
import {
  FINAL_STATUSES,
  MANUAL_TRANSITIONS,
  TicketStatus,
  TicketStatusCode,
  WORKING_STATUSES,
} from './ticket.constants.js';
import { seesAllTickets, ticketScope } from './ticket-scope.js';
import type {
  AssignTicketDto,
  CreateTicketDto,
  ListTicketsQuery,
  UpdateTicketDto,
} from './tickets.dto.js';

type TicketRow = typeof tickets.$inferSelect;
export interface LockedTicket extends TicketRow {
  statusCode: TicketStatusCode;
}

interface JoinedTicketRow {
  t: TicketRow;
  status: { id: number; code: string; name: string };
  priority: { id: number; code: string; name: string; level: number };
  category: { id: number; name: string };
  department: { id: number; name: string };
  requester: { id: number; name: string; email: string };
  assignee: { id: number; name: string } | null;
}

const requesterU = alias(users, 'requester');
const assigneeU = alias(users, 'assignee');

@Injectable()
export class TicketsService {
  private statusCache?: {
    byCode: Map<string, number>;
    byId: Map<number, string>;
  };

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
    private readonly access: AccessService,
    private readonly notifications: NotificationsService,
    private readonly sla: SlaService,
    private readonly settings: SettingsService,
  ) {}

  // ------------------------------------------------------------- lookups
  private async statuses() {
    if (!this.statusCache) {
      const rows = await this.db.select().from(ticketStatuses);
      this.statusCache = {
        byCode: new Map(rows.map((r) => [r.code, r.id])),
        byId: new Map(rows.map((r) => [r.id, r.code])),
      };
    }
    return this.statusCache;
  }

  private async statusId(code: TicketStatusCode): Promise<number> {
    const id = (await this.statuses()).byCode.get(code);
    if (!id)
      throw new Error(`Ticket status "${code}" is missing; run the seed`);
    return id;
  }

  // -------------------------------------------------------------- loading
  /** Row lock + status code. Hidden tickets look like they do not exist. */
  private async loadLocked(
    tx: Executor,
    user: AuthUser,
    id: number,
  ): Promise<LockedTicket> {
    const [row] = await tx
      .select()
      .from(tickets)
      .where(
        and(eq(tickets.id, id), isNull(tickets.deletedAt), ticketScope(user)),
      )
      .for('update');
    if (!row) throw notFound('Ticket');
    const code = (await this.statuses()).byId.get(
      row.statusId,
    ) as TicketStatusCode;
    return { ...row, statusCode: code };
  }

  async assertVisible(user: AuthUser, id: number): Promise<LockedTicket> {
    const [row] = await this.db
      .select()
      .from(tickets)
      .where(
        and(eq(tickets.id, id), isNull(tickets.deletedAt), ticketScope(user)),
      );
    if (!row) throw notFound('Ticket');
    const code = (await this.statuses()).byId.get(
      row.statusId,
    ) as TicketStatusCode;
    return { ...row, statusCode: code };
  }

  private isAssigneeOrStaff(user: AuthUser, t: TicketRow): boolean {
    return t.assigneeId === user.id || seesAllTickets(user);
  }

  private isRequesterOrStaff(user: AuthUser, t: TicketRow): boolean {
    return t.requesterId === user.id || seesAllTickets(user);
  }

  // ----------------------------------------------------------- presenting
  private select() {
    return {
      t: tickets,
      status: {
        id: ticketStatuses.id,
        code: ticketStatuses.code,
        name: ticketStatuses.name,
      },
      priority: {
        id: ticketPriorities.id,
        code: ticketPriorities.code,
        name: ticketPriorities.name,
        level: ticketPriorities.level,
      },
      category: { id: ticketCategories.id, name: ticketCategories.name },
      department: { id: departments.id, name: departments.name },
      requester: {
        id: requesterU.id,
        name: requesterU.name,
        email: requesterU.email,
      },
      assignee: { id: assigneeU.id, name: assigneeU.name },
    };
  }

  private baseQuery() {
    return this.db
      .select(this.select())
      .from(tickets)
      .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
      .innerJoin(ticketPriorities, eq(ticketPriorities.id, tickets.priorityId))
      .innerJoin(ticketCategories, eq(ticketCategories.id, tickets.categoryId))
      .innerJoin(departments, eq(departments.id, tickets.departmentId))
      .innerJoin(requesterU, eq(requesterU.id, tickets.requesterId))
      .leftJoin(assigneeU, eq(assigneeU.id, tickets.assigneeId));
  }

  private async present(rows: JoinedTicketRow[], detail = false) {
    const slaState = new Map<
      number,
      {
        createdAt: Date;
        resolvedAt: Date | null;
        firstResponseAt: Date | null;
        statusCode: string;
      }
    >();
    for (const r of rows) {
      slaState.set(r.t.id, {
        createdAt: r.t.createdAt,
        resolvedAt: r.t.resolvedAt,
        firstResponseAt: r.t.firstResponseAt,
        statusCode: r.status.code,
      });
    }
    const slaViews = await this.sla.viewFor([...slaState.keys()], slaState);

    return rows.map((r) => {
      const t = r.t;
      const sla: SlaView | null = slaViews.get(t.id) ?? null;
      const base = {
        id: t.id,
        ticket_number: t.ticketNumber,
        title: t.title,
        status: r.status,
        priority: r.priority,
        category: r.category,
        department: r.department,
        requester: detail
          ? r.requester
          : { id: r.requester.id, name: r.requester.name },
        assignee: r.assignee?.id ? r.assignee : null,
        asset_id: t.assetId,
        first_response_at: t.firstResponseAt
          ? t.firstResponseAt.toISOString()
          : null,
        resolved_at: t.resolvedAt ? t.resolvedAt.toISOString() : null,
        closed_at: t.closedAt ? t.closedAt.toISOString() : null,
        sla: sla && {
          status: sla.status,
          first_response_due_at: sla.first_response_due_at,
          resolution_due_at: sla.resolution_due_at,
          is_paused: sla.is_paused,
        },
        created_at: t.createdAt.toISOString(),
        updated_at: t.updatedAt.toISOString(),
      };
      if (!detail) return base;
      return {
        ...base,
        description: t.description,
        resolution_summary: t.resolutionSummary,
        cancelled_at: t.cancelledAt ? t.cancelledAt.toISOString() : null,
        reopen_count: t.reopenCount,
        sla,
      };
    });
  }

  // ----------------------------------------------------------- list/show
  async list(user: AuthUser, q: ListTicketsQuery) {
    const statusFilter = q.status
      ? sql`${ticketStatuses.code} = ${q.status}`
      : undefined;
    const breached = q.overdue
      ? sql`exists (select 1 from sla_tracking st where st.ticket_id = ${tickets.id}
          and (st.first_response_breached_at is not null or st.resolution_breached_at is not null))`
      : undefined;
    const where = and(
      isNull(tickets.deletedAt),
      ticketScope(user),
      statusFilter,
      q.priority_id ? eq(tickets.priorityId, q.priority_id) : undefined,
      q.category_id ? eq(tickets.categoryId, q.category_id) : undefined,
      q.department_id ? eq(tickets.departmentId, q.department_id) : undefined,
      q.assignee_id ? eq(tickets.assigneeId, q.assignee_id) : undefined,
      q.requester_id ? eq(tickets.requesterId, q.requester_id) : undefined,
      q.asset_id ? eq(tickets.assetId, q.asset_id) : undefined,
      q.unassigned ? isNull(tickets.assigneeId) : undefined,
      breached,
      q.date_from ? gte(tickets.createdAt, new Date(q.date_from)) : undefined,
      q.date_to ? lte(tickets.createdAt, new Date(q.date_to)) : undefined,
      q.search
        ? or(
            ilike(tickets.title, likePattern(q.search)),
            ilike(tickets.ticketNumber, likePattern(q.search)),
          )
        : undefined,
    );
    const sortable = {
      created_at: tickets.createdAt,
      updated_at: tickets.updatedAt,
      ticket_number: tickets.ticketNumber,
      title: tickets.title,
      priority: ticketPriorities.level,
      status: ticketStatuses.sortOrder,
    } as const;
    const col =
      sortable[q.sort_by as keyof typeof sortable] ?? tickets.createdAt;
    const order = q.sort_direction === 'asc' ? asc(col) : desc(col);

    const [rows, [{ total }]] = await Promise.all([
      this.baseQuery()
        .where(where)
        .orderBy(order, desc(tickets.id))
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(tickets)
        .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
        .where(where),
    ]);
    return { rows: await this.present(rows), total };
  }

  async show(user: AuthUser, id: number) {
    const [row] = await this.baseQuery().where(
      and(eq(tickets.id, id), isNull(tickets.deletedAt), ticketScope(user)),
    );
    if (!row) throw notFound('Ticket');
    const [detail] = await this.present([row], true);

    const t = row.t;
    const asset = t.assetId
      ? ((
          await this.db
            .select({
              id: assets.id,
              asset_code: assets.assetCode,
              brand: assets.brand,
              model: assets.model,
            })
            .from(assets)
            .where(eq(assets.id, t.assetId))
        )[0] ?? null)
      : null;
    const window = await this.settings.getNumber('ticket.reopen_window_days');
    return {
      ...detail,
      asset,
      allowed_actions: this.allowedActions(
        user,
        t,
        row.status.code as TicketStatusCode,
        window,
      ),
    };
  }

  /** What the current user can do with the ticket (drives UI buttons). */
  allowedActions(
    user: AuthUser,
    t: TicketRow,
    status: TicketStatusCode,
    reopenWindowDays: number,
  ): string[] {
    const out: string[] = [];
    const working = WORKING_STATUSES.includes(status);
    const staff = seesAllTickets(user);
    const isRequester = t.requesterId === user.id;
    const handler = this.isAssigneeOrStaff(user, t);

    if (
      (can(user, 'tickets.update') && working) ||
      (isRequester &&
        status === TicketStatus.OPEN &&
        can(user, 'tickets.create'))
    ) {
      out.push('update');
    }
    if (can(user, 'tickets.assign') && working) {
      out.push('assign');
      if (t.assigneeId) out.push('unassign');
    }
    if (can(user, 'tickets.change_status') && handler) {
      for (const next of MANUAL_TRANSITIONS[status] ?? [])
        out.push(`status:${next}`);
    }
    if (
      can(user, 'tickets.resolve') &&
      handler &&
      status === TicketStatus.IN_PROGRESS
    ) {
      out.push('resolve');
    }
    if (
      can(user, 'tickets.close') &&
      (isRequester || staff) &&
      status === TicketStatus.RESOLVED
    ) {
      out.push('close');
    }
    if (can(user, 'tickets.reopen') && (isRequester || staff)) {
      const closedOk =
        status === TicketStatus.CLOSED &&
        t.closedAt &&
        Date.now() - t.closedAt.getTime() <= reopenWindowDays * 86_400_000;
      if (status === TicketStatus.RESOLVED || closedOk) out.push('reopen');
    }
    if (
      can(user, 'tickets.cancel') &&
      ((isRequester && status === TicketStatus.OPEN) || (staff && working))
    ) {
      out.push('cancel');
    }
    if (can(user, 'tickets.comment') && !FINAL_STATUSES.includes(status)) {
      out.push('comment');
    }
    if (can(user, 'sla.pause') && handler && working)
      out.push('sla:pause', 'sla:resume');
    return out;
  }

  // -------------------------------------------------------------- history
  async addHistory(
    tx: Executor,
    ticketId: number,
    actorId: number | null,
    action: string,
    description: string,
    oldValue?: unknown,
    newValue?: unknown,
  ): Promise<void> {
    await tx.insert(ticketHistories).values({
      ticketId,
      actorId,
      action,
      description,
      oldValue: oldValue ?? null,
      newValue: newValue ?? null,
    });
  }

  async history(user: AuthUser, id: number) {
    await this.assertVisible(user, id);
    const rows = await this.db
      .select({ h: ticketHistories, actorName: users.name })
      .from(ticketHistories)
      .leftJoin(users, eq(users.id, ticketHistories.actorId))
      .where(eq(ticketHistories.ticketId, id))
      .orderBy(asc(ticketHistories.createdAt), asc(ticketHistories.id));
    return rows.map(({ h, actorName }) => ({
      id: h.id,
      action: h.action,
      description: h.description,
      actor: h.actorId ? { id: h.actorId, name: actorName } : null,
      old_value: h.oldValue,
      new_value: h.newValue,
      created_at: h.createdAt.toISOString(),
    }));
  }

  // --------------------------------------------------------------- create
  private async nextTicketNumber(tx: Executor, year: number): Promise<string> {
    const [row] = await tx
      .insert(ticketCounters)
      .values({ year, lastNumber: 1 })
      .onConflictDoUpdate({
        target: ticketCounters.year,
        set: { lastNumber: sql`${ticketCounters.lastNumber} + 1` },
      })
      .returning({ n: ticketCounters.lastNumber });
    return `CD-${year}-${String(row.n).padStart(6, '0')}`;
  }

  /** Staff may link any asset; others only assets currently assigned to them. */
  private async assertAssetLinkable(
    executor: Executor,
    user: AuthUser,
    requesterId: number,
    assetId: number,
  ) {
    const [asset] = await executor
      .select({ id: assets.id })
      .from(assets)
      .where(and(eq(assets.id, assetId), isNull(assets.deletedAt)));
    if (!asset) throw fieldError('asset_id', 'The selected asset is invalid.');
    if (can(user, 'tickets.assign') || can(user, 'tickets.update')) return;
    const [held] = await executor
      .select({ id: assetAssignments.id })
      .from(assetAssignments)
      .where(
        and(
          eq(assetAssignments.assetId, assetId),
          eq(assetAssignments.userId, requesterId),
          isNull(assetAssignments.returnedAt),
        ),
      );
    if (!held) throw fieldError('asset_id', 'The selected asset is invalid.');
  }

  async create(user: AuthUser, dto: CreateTicketDto) {
    const onBehalf =
      dto.requester_id !== undefined && dto.requester_id !== user.id;
    if (
      (onBehalf || dto.department_id !== undefined) &&
      !can(user, 'tickets.assign')
    ) {
      throw forbidden('You cannot create tickets on behalf of others.');
    }

    const created = await this.db.transaction(async (tx) => {
      const requesterId = dto.requester_id ?? user.id;
      const [requester] = await tx
        .select()
        .from(users)
        .where(
          and(
            eq(users.id, requesterId),
            isNull(users.deletedAt),
            eq(users.isActive, true),
          ),
        );
      if (!requester)
        throw fieldError('requester_id', 'The selected requester is invalid.');

      const departmentId = dto.department_id ?? requester.departmentId;
      if (!departmentId) {
        throw fieldError(
          'department_id',
          'The requester has no department. Ask an administrator to assign one.',
        );
      }
      const [department] = await tx
        .select({ id: departments.id })
        .from(departments)
        .where(eq(departments.id, departmentId));
      if (!department)
        throw fieldError(
          'department_id',
          'The selected department is invalid.',
        );

      const [category] = await tx
        .select()
        .from(ticketCategories)
        .where(
          and(
            eq(ticketCategories.id, dto.category_id),
            eq(ticketCategories.isActive, true),
          ),
        );
      if (!category)
        throw fieldError('category_id', 'The selected category is invalid.');
      const [priority] = await tx
        .select()
        .from(ticketPriorities)
        .where(
          and(
            eq(ticketPriorities.id, dto.priority_id),
            eq(ticketPriorities.isActive, true),
          ),
        );
      if (!priority)
        throw fieldError('priority_id', 'The selected priority is invalid.');
      if (dto.asset_id)
        await this.assertAssetLinkable(tx, user, requesterId, dto.asset_id);

      const now = new Date();
      const ticketNumber = await this.nextTicketNumber(
        tx,
        now.getUTCFullYear(),
      );
      const [ticket] = await tx
        .insert(tickets)
        .values({
          ticketNumber,
          requesterId,
          departmentId,
          categoryId: category.id,
          priorityId: priority.id,
          statusId: await this.statusId(TicketStatus.OPEN),
          assetId: dto.asset_id ?? null,
          title: dto.title.trim(),
          description: dto.description.trim(),
          createdAt: now,
        })
        .returning();

      await this.sla.createTracking(tx, {
        id: ticket.id,
        priorityId: ticket.priorityId,
        createdAt: ticket.createdAt,
      });
      await this.addHistory(
        tx,
        ticket.id,
        user.id,
        'created',
        'Ticket created',
        null,
        {
          status: TicketStatus.OPEN,
          priority: priority.code,
        },
      );
      await this.audit.log(
        {
          action: 'ticket.created',
          entityType: 'ticket',
          entityId: ticket.id,
          newValues: {
            ticket_number: ticketNumber,
            title: ticket.title,
            requester_id: requesterId,
          },
        },
        tx,
      );
      const managers = await this.access.usersWithPermission(
        'tickets.assign',
        tx,
      );
      await this.notifications.notify(
        managers.filter((id) => id !== user.id),
        {
          type: 'ticket.created',
          title: 'New ticket',
          message: `${ticketNumber}: ${ticket.title}`,
          data: { ticket_id: ticket.id },
        },
        tx,
      );
      return ticket;
    });
    return this.show(user, created.id);
  }

  // --------------------------------------------------------------- update
  async update(user: AuthUser, id: number, dto: UpdateTicketDto) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      const staffEdit =
        can(user, 'tickets.update') && WORKING_STATUSES.includes(t.statusCode);
      const ownerEdit =
        t.requesterId === user.id &&
        t.statusCode === TicketStatus.OPEN &&
        can(user, 'tickets.create');
      if (!staffEdit && !ownerEdit) {
        throw conflict('This ticket can no longer be edited.');
      }
      if (dto.priority_id !== undefined && !staffEdit) {
        throw forbidden('You cannot change the priority of this ticket.');
      }

      const patch: Partial<typeof tickets.$inferInsert> = {};
      const before: Record<string, unknown> = {};
      const after: Record<string, unknown> = {};
      const set = (
        key: keyof typeof patch,
        field: string,
        from: unknown,
        to: unknown,
      ) => {
        if (from === to) return;
        (patch as Record<string, unknown>)[key] = to;
        before[field] = from;
        after[field] = to;
      };

      if (dto.title !== undefined)
        set('title', 'title', t.title, dto.title.trim());
      if (dto.description !== undefined) {
        set(
          'description',
          'description',
          t.description,
          dto.description.trim(),
        );
      }
      if (dto.category_id !== undefined) {
        const [category] = await tx
          .select()
          .from(ticketCategories)
          .where(
            and(
              eq(ticketCategories.id, dto.category_id),
              eq(ticketCategories.isActive, true),
            ),
          );
        if (!category)
          throw fieldError('category_id', 'The selected category is invalid.');
        set('categoryId', 'category_id', t.categoryId, category.id);
      }
      if (dto.asset_id !== undefined) {
        if (dto.asset_id !== null) {
          await this.assertAssetLinkable(tx, user, t.requesterId, dto.asset_id);
        }
        set('assetId', 'asset_id', t.assetId, dto.asset_id);
      }
      let priorityChanged = false;
      if (dto.priority_id !== undefined && dto.priority_id !== t.priorityId) {
        const [priority] = await tx
          .select()
          .from(ticketPriorities)
          .where(
            and(
              eq(ticketPriorities.id, dto.priority_id),
              eq(ticketPriorities.isActive, true),
            ),
          );
        if (!priority)
          throw fieldError('priority_id', 'The selected priority is invalid.');
        set('priorityId', 'priority_id', t.priorityId, priority.id);
        priorityChanged = true;
      }

      if (Object.keys(patch).length === 0) return;
      await tx.update(tickets).set(patch).where(eq(tickets.id, id));
      if (priorityChanged) {
        await this.sla.recalculateForPriority(tx, {
          id,
          priorityId: patch.priorityId as number,
          createdAt: t.createdAt,
        });
      }
      await this.addHistory(
        tx,
        id,
        user.id,
        priorityChanged ? 'priority_changed' : 'updated',
        'Ticket details updated',
        before,
        after,
      );
      await this.audit.log(
        {
          action: 'ticket.updated',
          entityType: 'ticket',
          entityId: id,
          oldValues: before,
          newValues: after,
        },
        tx,
      );
    });
    return this.show(user, id);
  }

  // ------------------------------------------------------------ transitions
  /** Applies a status change and closes a pending-SLA pause when leaving pending. */
  private async moveTo(
    tx: Executor,
    t: LockedTicket,
    to: TicketStatusCode,
    extra: Partial<typeof tickets.$inferInsert> = {},
  ) {
    await tx
      .update(tickets)
      .set({ statusId: await this.statusId(to), ...extra })
      .where(eq(tickets.id, t.id));
    if (t.statusCode === TicketStatus.PENDING && to !== TicketStatus.PENDING) {
      await this.sla.resume(tx, t.id);
    }
  }

  private async notifyStatus(
    tx: Executor,
    t: LockedTicket,
    actor: AuthUser,
    to: TicketStatusCode,
    note?: string,
  ) {
    await this.notifications.notify(
      [t.requesterId, t.assigneeId].filter((id) => id !== actor.id),
      {
        type: 'ticket.status_changed',
        title: 'Ticket status changed',
        message: `${t.ticketNumber} is now ${to.replace('_', ' ')}${note ? `: ${note}` : ''}`,
        data: { ticket_id: t.id, status: to },
      },
      tx,
    );
  }

  private async recordTransition(
    tx: Executor,
    t: LockedTicket,
    actor: AuthUser,
    to: TicketStatusCode,
    action: string,
    description: string,
    auditAction: string,
    extraNew: Record<string, unknown> = {},
  ) {
    await this.addHistory(
      tx,
      t.id,
      actor.id,
      action,
      description,
      { status: t.statusCode },
      {
        status: to,
        ...extraNew,
      },
    );
    await this.audit.log(
      {
        action: auditAction,
        entityType: 'ticket',
        entityId: t.id,
        oldValues: { status: t.statusCode },
        newValues: { status: to, ...extraNew },
      },
      tx,
    );
  }

  async changeStatus(
    user: AuthUser,
    id: number,
    dto: { status: string; reason?: string; pause_sla?: boolean },
  ) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isAssigneeOrStaff(user, t)) {
        throw forbidden(
          'Only the assigned technician can change this ticket status.',
        );
      }
      const allowed = MANUAL_TRANSITIONS[t.statusCode] ?? [];
      const to = dto.status as TicketStatusCode;
      if (!allowed.includes(to)) {
        throw conflict(
          `A ticket cannot move from "${t.statusCode}" to "${dto.status}" this way.`,
        );
      }
      if (to === TicketStatus.IN_PROGRESS && !t.assigneeId) {
        throw conflict('Assign the ticket before starting work.');
      }
      if (to === TicketStatus.PENDING && !dto.reason?.trim()) {
        throw fieldError(
          'reason',
          'A reason is required when setting a ticket to pending.',
        );
      }
      if (dto.pause_sla && to !== TicketStatus.PENDING) {
        throw fieldError(
          'pause_sla',
          'The SLA can only be paused together with the pending status.',
        );
      }

      await this.moveTo(tx, t, to);
      if (to === TicketStatus.PENDING && dto.pause_sla) {
        await this.sla.pause(tx, id, dto.reason!.trim(), user.id);
      }
      await this.recordTransition(
        tx,
        t,
        user,
        to,
        'status_changed',
        dto.reason?.trim() || `Status changed to ${to}`,
        'ticket.status_changed',
        { sla_paused: !!dto.pause_sla },
      );
      await this.notifyStatus(tx, t, user, to, dto.reason?.trim());
    });
    return this.show(user, id);
  }

  async assign(user: AuthUser, id: number, dto: AssignTicketDto) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!WORKING_STATUSES.includes(t.statusCode)) {
        throw conflict(`A ${t.statusCode} ticket cannot be assigned.`);
      }
      if (t.assigneeId === dto.technician_id) {
        throw conflict('The ticket is already assigned to this technician.');
      }
      const eligible = await this.access.usersWithPermission(
        'tickets.assignable',
        tx,
      );
      if (!eligible.includes(dto.technician_id)) {
        throw fieldError(
          'technician_id',
          'The selected user cannot be assigned tickets.',
        );
      }

      const now = new Date();
      const previous = t.assigneeId;
      if (previous) {
        await tx
          .update(ticketAssignments)
          .set({ unassignedAt: now })
          .where(
            and(
              eq(ticketAssignments.ticketId, id),
              isNull(ticketAssignments.unassignedAt),
            ),
          );
      }
      await tx.insert(ticketAssignments).values({
        ticketId: id,
        assignedTo: dto.technician_id,
        assignedBy: user.id,
        assignedAt: now,
        notes: dto.notes ?? null,
      });
      // A (re)assigned ticket waits for the new technician to start.
      await this.moveTo(tx, t, TicketStatus.ASSIGNED, {
        assigneeId: dto.technician_id,
      });
      await this.addHistory(
        tx,
        id,
        user.id,
        previous ? 'reassigned' : 'assigned',
        previous ? 'Ticket reassigned' : 'Ticket assigned',
        { assignee_id: previous, status: t.statusCode },
        {
          assignee_id: dto.technician_id,
          status: TicketStatus.ASSIGNED,
          notes: dto.notes ?? null,
        },
      );
      await this.audit.log(
        {
          action: previous ? 'ticket.reassigned' : 'ticket.assigned',
          entityType: 'ticket',
          entityId: id,
          oldValues: { assignee_id: previous },
          newValues: { assignee_id: dto.technician_id },
        },
        tx,
      );
      await this.notifications.notify(
        [dto.technician_id],
        {
          type: 'ticket.assigned',
          title: 'Ticket assigned to you',
          message: `${t.ticketNumber}: ${t.title}`,
          data: { ticket_id: id },
        },
        tx,
      );
      await this.notifications.notify(
        [t.requesterId, previous].filter((x) => x !== user.id),
        {
          type: 'ticket.assigned',
          title: 'Ticket assignment changed',
          message: `${t.ticketNumber} has a new assignee`,
          data: { ticket_id: id },
        },
        tx,
      );
    });
    return this.show(user, id);
  }

  async unassign(user: AuthUser, id: number, notes?: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!WORKING_STATUSES.includes(t.statusCode)) {
        throw conflict(`A ${t.statusCode} ticket cannot be unassigned.`);
      }
      if (!t.assigneeId) throw conflict('The ticket has no active assignment.');

      await tx
        .update(ticketAssignments)
        .set({
          unassignedAt: new Date(),
          notes: notes ?? sql`${ticketAssignments.notes}`,
        })
        .where(
          and(
            eq(ticketAssignments.ticketId, id),
            isNull(ticketAssignments.unassignedAt),
          ),
        );
      await this.moveTo(tx, t, TicketStatus.OPEN, { assigneeId: null });
      await this.addHistory(
        tx,
        id,
        user.id,
        'unassigned',
        'Ticket unassigned',
        { assignee_id: t.assigneeId, status: t.statusCode },
        { assignee_id: null, status: TicketStatus.OPEN },
      );
      await this.audit.log(
        {
          action: 'ticket.unassigned',
          entityType: 'ticket',
          entityId: id,
          oldValues: { assignee_id: t.assigneeId },
          newValues: { assignee_id: null },
        },
        tx,
      );
      await this.notifications.notify(
        [t.assigneeId].filter((x) => x !== user.id),
        {
          type: 'ticket.assigned',
          title: 'Ticket unassigned',
          message: `${t.ticketNumber} was removed from your queue`,
          data: { ticket_id: id },
        },
        tx,
      );
    });
    return this.show(user, id);
  }

  async resolve(user: AuthUser, id: number, resolutionSummary: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isAssigneeOrStaff(user, t)) {
        throw forbidden(
          'Only the assigned technician can resolve this ticket.',
        );
      }
      if (t.statusCode !== TicketStatus.IN_PROGRESS) {
        throw conflict('Only tickets that are in progress can be resolved.');
      }
      const now = new Date();
      // Resolving counts as a response if nobody answered the requester yet.
      const firstResponseAt = t.firstResponseAt ?? now;
      await this.moveTo(tx, t, TicketStatus.RESOLVED, {
        resolvedAt: now,
        firstResponseAt,
        resolutionSummary: resolutionSummary.trim(),
      });
      if (!t.firstResponseAt) await this.sla.recordFirstResponse(tx, id, now);
      await this.sla.recordResolution(tx, id, now);
      await this.recordTransition(
        tx,
        t,
        user,
        TicketStatus.RESOLVED,
        'resolved',
        'Ticket resolved',
        'ticket.resolved',
        { resolution_summary: resolutionSummary.trim() },
      );
      await this.notifyStatus(tx, t, user, TicketStatus.RESOLVED);
    });
    return this.show(user, id);
  }

  async close(user: AuthUser, id: number, note?: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isRequesterOrStaff(user, t)) {
        throw forbidden(
          'Only the requester or IT staff can close this ticket.',
        );
      }
      if (t.statusCode !== TicketStatus.RESOLVED) {
        throw conflict('Only resolved tickets can be closed.');
      }
      await this.moveTo(tx, t, TicketStatus.CLOSED, { closedAt: new Date() });
      await this.recordTransition(
        tx,
        t,
        user,
        TicketStatus.CLOSED,
        'closed',
        note?.trim() || 'Ticket closed',
        'ticket.closed',
      );
      await this.notifyStatus(tx, t, user, TicketStatus.CLOSED);
    });
    return this.show(user, id);
  }

  async reopen(user: AuthUser, id: number, reason: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isRequesterOrStaff(user, t)) {
        throw forbidden(
          'Only the requester or IT staff can reopen this ticket.',
        );
      }
      if (t.statusCode === TicketStatus.CLOSED) {
        const window = await this.settings.getNumber(
          'ticket.reopen_window_days',
          tx,
        );
        const age = Date.now() - (t.closedAt?.getTime() ?? 0);
        if (age > window * 86_400_000) {
          throw conflict(`The reopen window of ${window} days has passed.`);
        }
      } else if (t.statusCode !== TicketStatus.RESOLVED) {
        throw conflict(
          'Only resolved or recently closed tickets can be reopened.',
        );
      }
      const to = t.assigneeId ? TicketStatus.IN_PROGRESS : TicketStatus.OPEN;
      await this.moveTo(tx, t, to, {
        resolvedAt: null,
        closedAt: null,
        reopenCount: t.reopenCount + 1,
      });
      await this.recordTransition(
        tx,
        t,
        user,
        to,
        'reopened',
        reason.trim(),
        'ticket.reopened',
        { reason: reason.trim() },
      );
      await this.notifyStatus(tx, t, user, to, reason.trim());
    });
    return this.show(user, id);
  }

  async cancel(user: AuthUser, id: number, reason: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      const staff = seesAllTickets(user);
      const ownerCancel =
        t.requesterId === user.id && t.statusCode === TicketStatus.OPEN;
      const staffCancel = staff && WORKING_STATUSES.includes(t.statusCode);
      if (!ownerCancel && !staffCancel) {
        if (t.requesterId === user.id || staff) {
          throw conflict('This ticket can no longer be cancelled.');
        }
        throw forbidden();
      }
      await tx
        .update(ticketAssignments)
        .set({ unassignedAt: new Date() })
        .where(
          and(
            eq(ticketAssignments.ticketId, id),
            isNull(ticketAssignments.unassignedAt),
          ),
        );
      await this.moveTo(tx, t, TicketStatus.CANCELLED, {
        cancelledAt: new Date(),
      });
      await this.sla.resume(tx, id);
      await this.recordTransition(
        tx,
        t,
        user,
        TicketStatus.CANCELLED,
        'cancelled',
        reason.trim(),
        'ticket.cancelled',
        { reason: reason.trim() },
      );
      await this.notifyStatus(
        tx,
        t,
        user,
        TicketStatus.CANCELLED,
        reason.trim(),
      );
    });
    return this.show(user, id);
  }

  // ------------------------------------------------------------------ SLA
  async pauseSla(user: AuthUser, id: number, reason: string) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isAssigneeOrStaff(user, t)) {
        throw forbidden('Only the assigned technician can pause the SLA.');
      }
      if (!WORKING_STATUSES.includes(t.statusCode)) {
        throw conflict('The SLA of a finished ticket cannot be paused.');
      }
      await this.sla.pause(tx, id, reason.trim(), user.id);
      await this.addHistory(tx, id, user.id, 'sla_paused', reason.trim());
      await this.audit.log(
        {
          action: 'ticket.sla_paused',
          entityType: 'ticket',
          entityId: id,
          newValues: { reason: reason.trim() },
        },
        tx,
      );
    });
    return this.show(user, id);
  }

  async resumeSla(user: AuthUser, id: number) {
    await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (!this.isAssigneeOrStaff(user, t)) {
        throw forbidden('Only the assigned technician can resume the SLA.');
      }
      if (!(await this.sla.resume(tx, id)))
        throw conflict('The SLA is not paused.');
      await this.addHistory(tx, id, user.id, 'sla_resumed', 'SLA resumed');
      await this.audit.log(
        { action: 'ticket.sla_resumed', entityType: 'ticket', entityId: id },
        tx,
      );
    });
    return this.show(user, id);
  }

  // ------------------------------------------------------------- comments
  async addComment(
    user: AuthUser,
    id: number,
    dto: { body: string; visibility?: 'public' | 'internal' },
  ) {
    const visibility = dto.visibility ?? 'public';
    if (visibility === 'internal' && !can(user, 'tickets.comment_internal')) {
      throw forbidden('You cannot write internal notes.');
    }
    const comment = await this.db.transaction(async (tx) => {
      const t = await this.loadLocked(tx, user, id);
      if (FINAL_STATUSES.includes(t.statusCode)) {
        throw conflict('Comments are closed on a finished ticket.');
      }
      const [row] = await tx
        .insert(ticketComments)
        .values({
          ticketId: id,
          userId: user.id,
          body: dto.body.trim(),
          visibility,
        })
        .returning();

      // First response: first public reply from someone other than the requester.
      if (
        visibility === 'public' &&
        user.id !== t.requesterId &&
        !t.firstResponseAt
      ) {
        const now = new Date();
        await tx
          .update(tickets)
          .set({ firstResponseAt: now })
          .where(eq(tickets.id, id));
        await this.sla.recordFirstResponse(tx, id, now);
        await this.addHistory(
          tx,
          id,
          user.id,
          'first_response',
          'First response sent to the requester',
        );
      }
      await this.addHistory(
        tx,
        id,
        user.id,
        visibility === 'internal' ? 'internal_note' : 'comment_added',
        visibility === 'internal' ? 'Internal note added' : 'Comment added',
      );
      const recipients =
        visibility === 'internal'
          ? [t.assigneeId]
          : [t.requesterId, t.assigneeId];
      await this.notifications.notify(
        recipients.filter((x) => x !== user.id),
        {
          type: 'ticket.comment',
          title: 'New comment',
          message: `${t.ticketNumber}: ${dto.body.trim().slice(0, 120)}`,
          data: { ticket_id: id, comment_id: row.id },
        },
        tx,
      );
      return row;
    });
    return this.presentComment(comment, user.name);
  }

  private presentComment(
    c: typeof ticketComments.$inferSelect,
    authorName: string | null,
  ) {
    return {
      id: c.id,
      ticket_id: c.ticketId,
      body: c.body,
      visibility: c.visibility,
      author: { id: c.userId, name: authorName },
      created_at: c.createdAt.toISOString(),
    };
  }

  async listComments(user: AuthUser, id: number) {
    await this.assertVisible(user, id);
    const rows = await this.db
      .select({ c: ticketComments, name: users.name })
      .from(ticketComments)
      .innerJoin(users, eq(users.id, ticketComments.userId))
      .where(
        and(
          eq(ticketComments.ticketId, id),
          can(user, 'tickets.comment_internal')
            ? undefined
            : eq(ticketComments.visibility, 'public'),
        ),
      )
      .orderBy(asc(ticketComments.createdAt), asc(ticketComments.id));
    return rows.map((r) => this.presentComment(r.c, r.name));
  }

  async slaPauses(user: AuthUser, id: number) {
    await this.assertVisible(user, id);
    return this.sla.pausesOf(id);
  }

  /** Overdue helper for reports. */
  static breachedCondition(): SQL {
    return sql`${slaTracking.firstResponseBreachedAt} is not null or ${slaTracking.resolutionBreachedAt} is not null`;
  }

  static assigned(): SQL {
    return isNotNull(tickets.assigneeId);
  }
}
