import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Executor } from '../../common/db/executor.js';
import { conflict } from '../../common/http/errors.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  businessCalendarDays,
  businessCalendarExceptions,
  businessCalendars,
  slaPauses,
  slaPolicies,
  slaPolicyPriorities,
  slaTracking,
  tickets,
} from '../../database/schema.js';
import { AccessService } from '../auth/access.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { SettingsService } from '../settings/settings.service.js';
import {
  addBusinessMinutes,
  businessMinutesBetween,
  CalendarConfig,
} from './business-time.js';

export interface SlaView {
  ticket_id: number;
  policy_id: number;
  first_response_due_at: string;
  resolution_due_at: string;
  first_response_breached_at: string | null;
  resolution_breached_at: string | null;
  paused_seconds: number;
  paused_business_minutes: number;
  is_paused: boolean;
  status: 'on_track' | 'at_risk' | 'paused' | 'breached' | 'met' | 'cancelled';
}

type TrackingRow = typeof slaTracking.$inferSelect;

@Injectable()
export class SlaService {
  private readonly logger = new Logger(SlaService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly notifications: NotificationsService,
    private readonly access: AccessService,
    private readonly settings: SettingsService,
  ) {}

  // ------------------------------------------------------------- calendars
  async loadCalendar(
    calendarId: number,
    executor?: Executor,
  ): Promise<CalendarConfig> {
    const db = executor ?? this.db;
    const [calendar] = await db
      .select()
      .from(businessCalendars)
      .where(eq(businessCalendars.id, calendarId));
    const [days, exceptions] = await Promise.all([
      db
        .select()
        .from(businessCalendarDays)
        .where(eq(businessCalendarDays.businessCalendarId, calendarId)),
      db
        .select()
        .from(businessCalendarExceptions)
        .where(eq(businessCalendarExceptions.businessCalendarId, calendarId)),
    ]);
    return {
      timezone: calendar.timezone,
      days: new Map(
        days.map((d) => [
          d.dayOfWeek,
          { isWorkingDay: d.isWorkingDay, start: d.startTime, end: d.endTime },
        ]),
      ),
      exceptions: new Map(
        exceptions.map((e) => [
          e.exceptionDate,
          { isWorkingDay: e.isWorkingDay, start: e.startTime, end: e.endTime },
        ]),
      ),
    };
  }

  private async calendarOfPolicy(policyId: number, executor: Executor) {
    const [policy] = await executor
      .select({ calendarId: slaPolicies.businessCalendarId })
      .from(slaPolicies)
      .where(eq(slaPolicies.id, policyId));
    return this.loadCalendar(policy.calendarId, executor);
  }

  // -------------------------------------------------------------- creation
  /** Creates the SLA record of a new ticket from the default active policy. */
  async createTracking(
    tx: Executor,
    ticket: { id: number; priorityId: number; createdAt: Date },
  ): Promise<void> {
    const [policy] = await tx
      .select()
      .from(slaPolicies)
      .where(
        and(eq(slaPolicies.isDefault, true), eq(slaPolicies.isActive, true)),
      );
    if (!policy) {
      this.logger.warn(`No default SLA policy: ticket ${ticket.id} has no SLA`);
      return;
    }
    const [target] = await tx
      .select()
      .from(slaPolicyPriorities)
      .where(
        and(
          eq(slaPolicyPriorities.slaPolicyId, policy.id),
          eq(slaPolicyPriorities.priorityId, ticket.priorityId),
        ),
      );
    if (!target) {
      this.logger.warn(
        `SLA policy ${policy.id} has no target for priority ${ticket.priorityId}`,
      );
      return;
    }
    const calendar = await this.loadCalendar(policy.businessCalendarId, tx);
    await tx.insert(slaTracking).values({
      ticketId: ticket.id,
      slaPolicyId: policy.id,
      firstResponseDueAt: addBusinessMinutes(
        calendar,
        ticket.createdAt,
        target.responseTargetMinutes,
      ),
      resolutionDueAt: addBusinessMinutes(
        calendar,
        ticket.createdAt,
        target.resolutionTargetMinutes,
      ),
    });
  }

  /** Recomputes deadlines after a priority change (policy is kept). */
  async recalculateForPriority(
    tx: Executor,
    ticket: { id: number; priorityId: number; createdAt: Date },
  ): Promise<void> {
    const tracking = await this.lockTracking(tx, ticket.id);
    if (!tracking) return;
    const [target] = await tx
      .select()
      .from(slaPolicyPriorities)
      .where(
        and(
          eq(slaPolicyPriorities.slaPolicyId, tracking.slaPolicyId),
          eq(slaPolicyPriorities.priorityId, ticket.priorityId),
        ),
      );
    if (!target) return;
    const calendar = await this.calendarOfPolicy(tracking.slaPolicyId, tx);
    await tx
      .update(slaTracking)
      .set({
        firstResponseDueAt: addBusinessMinutes(
          calendar,
          ticket.createdAt,
          target.responseTargetMinutes + tracking.pausedMinutes,
        ),
        resolutionDueAt: addBusinessMinutes(
          calendar,
          ticket.createdAt,
          target.resolutionTargetMinutes + tracking.pausedMinutes,
        ),
        // A new, later deadline may need a fresh warning.
        firstResponseWarnedAt: null,
        resolutionWarnedAt: null,
      })
      .where(eq(slaTracking.id, tracking.id));
  }

  // ----------------------------------------------------------- pause/resume
  private async lockTracking(
    tx: Executor,
    ticketId: number,
  ): Promise<TrackingRow | undefined> {
    const [row] = await tx
      .select()
      .from(slaTracking)
      .where(eq(slaTracking.ticketId, ticketId))
      .for('update');
    return row;
  }

  async pause(
    tx: Executor,
    ticketId: number,
    reason: string,
    actorId: number,
  ): Promise<void> {
    const tracking = await this.lockTracking(tx, ticketId);
    if (!tracking) throw conflict('This ticket has no SLA tracking.');
    const [open] = await tx
      .select({ id: slaPauses.id })
      .from(slaPauses)
      .where(
        and(
          eq(slaPauses.slaTrackingId, tracking.id),
          sql`${slaPauses.endedAt} is null`,
        ),
      );
    if (open) throw conflict('The SLA is already paused.');
    await tx.insert(slaPauses).values({
      slaTrackingId: tracking.id,
      startedAt: new Date(),
      reason: reason.slice(0, 255),
      createdBy: actorId,
    });
  }

  /**
   * Ends an open pause (if any) and pushes the deadlines out by the business
   * minutes that passed while paused. Returns true when a pause was closed.
   */
  async resume(
    tx: Executor,
    ticketId: number,
    now = new Date(),
  ): Promise<boolean> {
    const tracking = await this.lockTracking(tx, ticketId);
    if (!tracking) return false;
    const [open] = await tx
      .select()
      .from(slaPauses)
      .where(
        and(
          eq(slaPauses.slaTrackingId, tracking.id),
          sql`${slaPauses.endedAt} is null`,
        ),
      );
    if (!open) return false;

    const calendar = await this.calendarOfPolicy(tracking.slaPolicyId, tx);
    const minutes = businessMinutesBetween(calendar, open.startedAt, now);
    await tx
      .update(slaPauses)
      .set({ endedAt: now })
      .where(eq(slaPauses.id, open.id));

    const [ticket] = await tx
      .select({
        firstResponseAt: tickets.firstResponseAt,
        resolvedAt: tickets.resolvedAt,
      })
      .from(tickets)
      .where(eq(tickets.id, ticketId));
    const patch: Partial<typeof slaTracking.$inferInsert> = {
      pausedMinutes: tracking.pausedMinutes + minutes,
    };
    if (minutes > 0) {
      if (!ticket.firstResponseAt) {
        patch.firstResponseDueAt = addBusinessMinutes(
          calendar,
          tracking.firstResponseDueAt,
          minutes,
        );
        patch.firstResponseWarnedAt = null;
      }
      if (!ticket.resolvedAt) {
        patch.resolutionDueAt = addBusinessMinutes(
          calendar,
          tracking.resolutionDueAt,
          minutes,
        );
        patch.resolutionWarnedAt = null;
      }
    }
    await tx
      .update(slaTracking)
      .set(patch)
      .where(eq(slaTracking.id, tracking.id));
    return true;
  }

  // ------------------------------------------------------- milestone events
  async recordFirstResponse(
    tx: Executor,
    ticketId: number,
    at: Date,
  ): Promise<void> {
    const tracking = await this.lockTracking(tx, ticketId);
    if (!tracking || tracking.firstResponseBreachedAt) return;
    if (
      at > tracking.firstResponseDueAt &&
      !(await this.isPaused(tx, tracking.id))
    ) {
      await tx
        .update(slaTracking)
        .set({ firstResponseBreachedAt: tracking.firstResponseDueAt })
        .where(eq(slaTracking.id, tracking.id));
    }
  }

  async recordResolution(
    tx: Executor,
    ticketId: number,
    at: Date,
  ): Promise<void> {
    // Close any open pause first so the deadline reflects the paused time.
    await this.resume(tx, ticketId, at);
    const tracking = await this.lockTracking(tx, ticketId);
    if (!tracking || tracking.resolutionBreachedAt) return;
    if (at > tracking.resolutionDueAt) {
      await tx
        .update(slaTracking)
        .set({ resolutionBreachedAt: tracking.resolutionDueAt })
        .where(eq(slaTracking.id, tracking.id));
    }
  }

  private async isPaused(
    executor: Executor,
    trackingId: number,
  ): Promise<boolean> {
    const [open] = await executor
      .select({ id: slaPauses.id })
      .from(slaPauses)
      .where(
        and(
          eq(slaPauses.slaTrackingId, trackingId),
          sql`${slaPauses.endedAt} is null`,
        ),
      );
    return !!open;
  }

  // ----------------------------------------------------------------- views
  async viewFor(
    ticketIds: number[],
    ticketState: Map<
      number,
      {
        createdAt: Date;
        resolvedAt: Date | null;
        firstResponseAt: Date | null;
        statusCode: string;
      }
    >,
  ): Promise<Map<number, SlaView>> {
    const result = new Map<number, SlaView>();
    if (ticketIds.length === 0) return result;
    const rows = await this.db
      .select({
        t: slaTracking,
        pausedSeconds: sql<number>`coalesce((select sum(extract(epoch from coalesce(p.ended_at, now()) - p.started_at)) from sla_pauses p where p.sla_tracking_id = ${slaTracking.id}), 0)::float8`,
        isPaused: sql<boolean>`exists (select 1 from sla_pauses p where p.sla_tracking_id = ${slaTracking.id} and p.ended_at is null)`,
      })
      .from(slaTracking)
      .where(inArray(slaTracking.ticketId, ticketIds));

    const threshold = await this.settings.getNumber(
      'sla.warning_threshold_percent',
    );
    for (const { t, pausedSeconds, isPaused } of rows) {
      const state = ticketState.get(t.ticketId);
      if (!state) continue;
      let status: SlaView['status'];
      const breached = !!(t.firstResponseBreachedAt || t.resolutionBreachedAt);
      if (state.statusCode === 'cancelled') status = 'cancelled';
      else if (breached) status = 'breached';
      else if (state.resolvedAt || state.statusCode === 'closed')
        status = 'met';
      else if (isPaused) status = 'paused';
      else {
        const due = state.firstResponseAt
          ? t.resolutionDueAt
          : t.firstResponseDueAt;
        const total = due.getTime() - state.createdAt.getTime();
        const used = Date.now() - state.createdAt.getTime();
        status =
          total > 0 && used / total >= threshold / 100 ? 'at_risk' : 'on_track';
      }
      result.set(t.ticketId, {
        ticket_id: t.ticketId,
        policy_id: t.slaPolicyId,
        first_response_due_at: t.firstResponseDueAt.toISOString(),
        resolution_due_at: t.resolutionDueAt.toISOString(),
        first_response_breached_at: t.firstResponseBreachedAt
          ? t.firstResponseBreachedAt.toISOString()
          : null,
        resolution_breached_at: t.resolutionBreachedAt
          ? t.resolutionBreachedAt.toISOString()
          : null,
        paused_seconds: Math.round(pausedSeconds),
        paused_business_minutes: t.pausedMinutes,
        is_paused: isPaused,
        status,
      });
    }
    return result;
  }

  async pausesOf(ticketId: number) {
    const rows = await this.db
      .select({ p: slaPauses })
      .from(slaPauses)
      .innerJoin(slaTracking, eq(slaTracking.id, slaPauses.slaTrackingId))
      .where(eq(slaTracking.ticketId, ticketId))
      .orderBy(asc(slaPauses.startedAt));
    return rows.map(({ p }) => ({
      id: p.id,
      started_at: p.startedAt.toISOString(),
      ended_at: p.endedAt ? p.endedAt.toISOString() : null,
      reason: p.reason,
    }));
  }

  // ------------------------------------------------------------- scheduler
  /** Marks breaches and sends warnings. Safe to run repeatedly. */
  async runChecks(): Promise<{ breached: number; warned: number }> {
    const notPaused = sql`not exists (select 1 from sla_pauses p where p.sla_tracking_id = st.id and p.ended_at is null)`;
    const live = sql`s.code in ('open','assigned','in_progress','pending')`;
    const pct = await this.settings.getNumber('sla.warning_threshold_percent');

    type Hit = {
      id: number;
      ticket_number: string;
      assignee_id: number | null;
    };
    const rows = <T>(r: { rows: T[] }) => r.rows;

    const responseBreaches = rows<Hit>(
      await this.db.execute(sql`
        update sla_tracking st set first_response_breached_at = st.first_response_due_at
        from tickets t join ticket_statuses s on s.id = t.status_id
        where t.id = st.ticket_id and t.deleted_at is null and ${live}
          and t.first_response_at is null and st.first_response_breached_at is null
          and st.first_response_due_at < now() and ${notPaused}
        returning t.id, t.ticket_number, t.assignee_id`),
    );
    const resolutionBreaches = rows<Hit>(
      await this.db.execute(sql`
        update sla_tracking st set resolution_breached_at = st.resolution_due_at
        from tickets t join ticket_statuses s on s.id = t.status_id
        where t.id = st.ticket_id and t.deleted_at is null and ${live}
          and t.resolved_at is null and st.resolution_breached_at is null
          and st.resolution_due_at < now() and ${notPaused}
        returning t.id, t.ticket_number, t.assignee_id`),
    );
    const responseWarnings = rows<Hit>(
      await this.db.execute(sql`
        update sla_tracking st set first_response_warned_at = now()
        from tickets t join ticket_statuses s on s.id = t.status_id
        where t.id = st.ticket_id and t.deleted_at is null and ${live}
          and t.first_response_at is null and st.first_response_breached_at is null
          and st.first_response_warned_at is null and ${notPaused}
          and now() >= t.created_at + (st.first_response_due_at - t.created_at) * (${pct}::float8 / 100)
        returning t.id, t.ticket_number, t.assignee_id`),
    );
    const resolutionWarnings = rows<Hit>(
      await this.db.execute(sql`
        update sla_tracking st set resolution_warned_at = now()
        from tickets t join ticket_statuses s on s.id = t.status_id
        where t.id = st.ticket_id and t.deleted_at is null and ${live}
          and t.resolved_at is null and st.resolution_breached_at is null
          and st.resolution_warned_at is null and ${notPaused}
          and now() >= t.created_at + (st.resolution_due_at - t.created_at) * (${pct}::float8 / 100)
        returning t.id, t.ticket_number, t.assignee_id`),
    );

    const managers = await this.access.usersWithPermission('tickets.assign');
    const send = async (
      hits: Hit[],
      type: string,
      title: string,
      what: string,
    ) => {
      for (const hit of hits) {
        await this.notifications.notify([hit.assignee_id, ...managers], {
          type,
          title,
          message: `Ticket ${hit.ticket_number}: ${what}`,
          data: { ticket_id: hit.id },
        });
      }
    };
    await send(
      responseBreaches,
      'sla.breached',
      'SLA breached',
      'first response deadline passed',
    );
    await send(
      resolutionBreaches,
      'sla.breached',
      'SLA breached',
      'resolution deadline passed',
    );
    await send(
      responseWarnings,
      'sla.warning',
      'SLA warning',
      'first response deadline is approaching',
    );
    await send(
      resolutionWarnings,
      'sla.warning',
      'SLA warning',
      'resolution deadline is approaching',
    );

    return {
      breached: responseBreaches.length + resolutionBreaches.length,
      warned: responseWarnings.length + resolutionWarnings.length,
    };
  }
}
