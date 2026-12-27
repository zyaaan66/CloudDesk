import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { and, asc, desc, eq, gte, isNull, lte, ne, sql } from 'drizzle-orm';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { conflict, fieldError, notFound } from '../../common/http/errors.js';
import { offsetOf, paginated } from '../../common/http/pagination.js';
import { ParseIdPipe } from '../../common/pipes/parse-id.pipe.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  businessCalendarDays,
  businessCalendarExceptions,
  businessCalendars,
  slaPolicies,
  slaPolicyPriorities,
  slaTracking,
  ticketPriorities,
  ticketStatuses,
  tickets,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { ticketScope } from '../tickets/ticket-scope.js';
import { isValidTimeZone, addBusinessMinutes } from './business-time.js';
import { CalendarDto, PolicyDto, TrackingQueryDto } from './sla.dto.js';
import { SlaService } from './sla.service.js';

@Controller()
export class SlaController {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly audit: AuditService,
    private readonly sla: SlaService,
  ) {}

  // ------------------------------------------------------------ calendars
  private validateCalendar(dto: CalendarDto) {
    if (!isValidTimeZone(dto.timezone)) {
      throw fieldError(
        'timezone',
        'The timezone is not a valid IANA timezone.',
      );
    }
    const dows = new Set(dto.days.map((d) => d.day_of_week));
    if (dows.size !== 7) {
      throw fieldError(
        'days',
        'Provide exactly one entry for each day of the week (1-7).',
      );
    }
    dto.days.forEach((d, i) => {
      if (d.is_working_day) {
        if (!d.start_time || !d.end_time || d.end_time <= d.start_time) {
          throw fieldError(
            `days.${i}.end_time`,
            'A working day needs an end time later than its start time.',
          );
        }
      }
    });
    if (!dto.days.some((d) => d.is_working_day)) {
      throw fieldError('days', 'At least one day must be a working day.');
    }
    const seen = new Set<string>();
    (dto.exceptions ?? []).forEach((e, i) => {
      if (seen.has(e.exception_date)) {
        throw fieldError(
          `exceptions.${i}.exception_date`,
          'Duplicate exception date.',
        );
      }
      seen.add(e.exception_date);
      if (
        e.is_working_day &&
        (!e.start_time || !e.end_time || e.end_time <= e.start_time)
      ) {
        throw fieldError(
          `exceptions.${i}.end_time`,
          'A working day needs an end time later than its start time.',
        );
      }
    });
  }

  private async writeCalendarChildren(
    tx: Parameters<Parameters<DrizzleDB['transaction']>[0]>[0],
    calendarId: number,
    dto: CalendarDto,
  ) {
    await tx
      .delete(businessCalendarDays)
      .where(eq(businessCalendarDays.businessCalendarId, calendarId));
    await tx
      .delete(businessCalendarExceptions)
      .where(eq(businessCalendarExceptions.businessCalendarId, calendarId));
    await tx.insert(businessCalendarDays).values(
      dto.days.map((d) => ({
        businessCalendarId: calendarId,
        dayOfWeek: d.day_of_week,
        isWorkingDay: d.is_working_day,
        startTime: d.is_working_day ? d.start_time! : null,
        endTime: d.is_working_day ? d.end_time! : null,
      })),
    );
    if (dto.exceptions?.length) {
      await tx.insert(businessCalendarExceptions).values(
        dto.exceptions.map((e) => ({
          businessCalendarId: calendarId,
          exceptionDate: e.exception_date,
          name: e.name,
          isWorkingDay: e.is_working_day,
          startTime: e.is_working_day ? e.start_time! : null,
          endTime: e.is_working_day ? e.end_time! : null,
        })),
      );
    }
  }

  private async calendarView(id: number) {
    const [c] = await this.db
      .select()
      .from(businessCalendars)
      .where(eq(businessCalendars.id, id));
    if (!c) throw notFound('Business calendar');
    const [days, exceptions] = await Promise.all([
      this.db
        .select()
        .from(businessCalendarDays)
        .where(eq(businessCalendarDays.businessCalendarId, id))
        .orderBy(asc(businessCalendarDays.dayOfWeek)),
      this.db
        .select()
        .from(businessCalendarExceptions)
        .where(eq(businessCalendarExceptions.businessCalendarId, id))
        .orderBy(asc(businessCalendarExceptions.exceptionDate)),
    ]);
    const hhmm = (t: string | null) => (t ? t.slice(0, 5) : null);
    return {
      id: c.id,
      name: c.name,
      timezone: c.timezone,
      is_active: c.isActive,
      days: days.map((d) => ({
        day_of_week: d.dayOfWeek,
        is_working_day: d.isWorkingDay,
        start_time: hhmm(d.startTime),
        end_time: hhmm(d.endTime),
      })),
      exceptions: exceptions.map((e) => ({
        exception_date: e.exceptionDate,
        name: e.name,
        is_working_day: e.isWorkingDay,
        start_time: hhmm(e.startTime),
        end_time: hhmm(e.endTime),
      })),
    };
  }

  @Get('business-calendars')
  @RequirePermissions('sla.view')
  async calendars() {
    const rows = await this.db
      .select({ id: businessCalendars.id })
      .from(businessCalendars)
      .orderBy(asc(businessCalendars.id));
    return {
      message: 'Business calendars retrieved successfully.',
      data: await Promise.all(rows.map((r) => this.calendarView(r.id))),
    };
  }

  @Post('business-calendars')
  @RequirePermissions('sla.manage')
  async createCalendar(@Body() dto: CalendarDto) {
    this.validateCalendar(dto);
    const id = await this.db.transaction(async (tx) => {
      const [c] = await tx
        .insert(businessCalendars)
        .values({
          name: dto.name.trim(),
          timezone: dto.timezone,
          isActive: dto.is_active ?? true,
        })
        .returning({ id: businessCalendars.id });
      await this.writeCalendarChildren(tx, c.id, dto);
      await this.audit.log(
        {
          action: 'business_calendar.created',
          entityType: 'business_calendar',
          entityId: c.id,
          newValues: dto,
        },
        tx,
      );
      return c.id;
    });
    return {
      message: 'Business calendar created successfully.',
      data: await this.calendarView(id),
    };
  }

  @Put('business-calendars/:id')
  @RequirePermissions('sla.manage')
  async updateCalendar(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: CalendarDto,
  ) {
    const before = await this.calendarView(id);
    this.validateCalendar(dto);
    await this.db.transaction(async (tx) => {
      await tx
        .update(businessCalendars)
        .set({
          name: dto.name.trim(),
          timezone: dto.timezone,
          isActive: dto.is_active ?? before.is_active,
        })
        .where(eq(businessCalendars.id, id));
      await this.writeCalendarChildren(tx, id, dto);
    });
    const after = await this.calendarView(id);
    await this.audit.log({
      action: 'business_calendar.updated',
      entityType: 'business_calendar',
      entityId: id,
      oldValues: before,
      newValues: after,
    });
    return { message: 'Business calendar updated successfully.', data: after };
  }

  // -------------------------------------------------------------- policies
  private async policyView(id: number) {
    const [p] = await this.db
      .select()
      .from(slaPolicies)
      .where(eq(slaPolicies.id, id));
    if (!p) throw notFound('SLA policy');
    const targets = await this.db
      .select({
        t: slaPolicyPriorities,
        code: ticketPriorities.code,
        name: ticketPriorities.name,
        level: ticketPriorities.level,
      })
      .from(slaPolicyPriorities)
      .innerJoin(
        ticketPriorities,
        eq(ticketPriorities.id, slaPolicyPriorities.priorityId),
      )
      .where(eq(slaPolicyPriorities.slaPolicyId, id))
      .orderBy(asc(ticketPriorities.level));
    return {
      id: p.id,
      business_calendar_id: p.businessCalendarId,
      name: p.name,
      description: p.description,
      is_active: p.isActive,
      is_default: p.isDefault,
      priorities: targets.map((x) => ({
        priority_id: x.t.priorityId,
        priority: { code: x.code, name: x.name, level: x.level },
        response_target_minutes: x.t.responseTargetMinutes,
        resolution_target_minutes: x.t.resolutionTargetMinutes,
      })),
    };
  }

  private async validatePolicy(dto: PolicyDto) {
    const [calendar] = await this.db
      .select({
        id: businessCalendars.id,
        isActive: businessCalendars.isActive,
      })
      .from(businessCalendars)
      .where(eq(businessCalendars.id, dto.business_calendar_id));
    if (!calendar)
      throw fieldError(
        'business_calendar_id',
        'The selected calendar is invalid.',
      );
    const ids = dto.priorities.map((p) => p.priority_id);
    if (new Set(ids).size !== ids.length) {
      throw fieldError('priorities', 'Each priority can only appear once.');
    }
    const known = await this.db
      .select({ id: ticketPriorities.id })
      .from(ticketPriorities);
    const knownIds = new Set(known.map((k) => k.id));
    dto.priorities.forEach((p, i) => {
      if (!knownIds.has(p.priority_id)) {
        throw fieldError(
          `priorities.${i}.priority_id`,
          'The selected priority is invalid.',
        );
      }
      if (p.resolution_target_minutes < p.response_target_minutes) {
        throw fieldError(
          `priorities.${i}.resolution_target_minutes`,
          'The resolution target cannot be shorter than the response target.',
        );
      }
    });
    if (dto.is_default && dto.is_active === false) {
      throw fieldError('is_active', 'The default policy must be active.');
    }
    if (dto.is_default || dto.is_active !== false) {
      // The default policy must cover every priority, or tickets would get no SLA.
      if (dto.is_default && ids.length !== knownIds.size) {
        throw fieldError(
          'priorities',
          'The default policy must define targets for every priority.',
        );
      }
    }
    // Sanity check that the calendar can actually produce deadlines.
    try {
      const cfg = await this.sla.loadCalendar(dto.business_calendar_id);
      addBusinessMinutes(cfg, new Date(), 1);
    } catch {
      throw fieldError(
        'business_calendar_id',
        'The selected calendar has no working time.',
      );
    }
  }

  @Get('sla/policies')
  @RequirePermissions('sla.view')
  async policies() {
    const rows = await this.db
      .select({ id: slaPolicies.id })
      .from(slaPolicies)
      .orderBy(asc(slaPolicies.id));
    return {
      message: 'SLA policies retrieved successfully.',
      data: await Promise.all(rows.map((r) => this.policyView(r.id))),
    };
  }

  @Get('sla/policies/:id')
  @RequirePermissions('sla.view')
  async policy(@Param('id', ParseIdPipe) id: number) {
    return {
      message: 'SLA policy retrieved successfully.',
      data: await this.policyView(id),
    };
  }

  private async writePolicy(
    id: number | null,
    dto: PolicyDto,
  ): Promise<number> {
    return this.db.transaction(async (tx) => {
      let policyId = id;
      const values = {
        businessCalendarId: dto.business_calendar_id,
        name: dto.name.trim(),
        description: dto.description ?? null,
        isActive: dto.is_active ?? true,
        isDefault: dto.is_default ?? false,
      };
      if (values.isDefault) {
        await tx
          .update(slaPolicies)
          .set({ isDefault: false })
          .where(
            and(
              eq(slaPolicies.isDefault, true),
              id ? ne(slaPolicies.id, id) : undefined,
            ),
          );
      }
      if (policyId === null) {
        const [row] = await tx
          .insert(slaPolicies)
          .values(values)
          .returning({ id: slaPolicies.id });
        policyId = row.id;
      } else {
        await tx
          .update(slaPolicies)
          .set(values)
          .where(eq(slaPolicies.id, policyId));
        await tx
          .delete(slaPolicyPriorities)
          .where(eq(slaPolicyPriorities.slaPolicyId, policyId));
      }
      await tx.insert(slaPolicyPriorities).values(
        dto.priorities.map((p) => ({
          slaPolicyId: policyId,
          priorityId: p.priority_id,
          responseTargetMinutes: p.response_target_minutes,
          resolutionTargetMinutes: p.resolution_target_minutes,
        })),
      );
      return policyId;
    });
  }

  @Post('sla/policies')
  @RequirePermissions('sla.manage')
  async createPolicy(@Body() dto: PolicyDto) {
    await this.validatePolicy(dto);
    const id = await this.writePolicy(null, dto);
    const view = await this.policyView(id);
    await this.audit.log({
      action: 'sla_policy.created',
      entityType: 'sla_policy',
      entityId: id,
      newValues: view,
    });
    return { message: 'SLA policy created successfully.', data: view };
  }

  @Put('sla/policies/:id')
  @RequirePermissions('sla.manage')
  async updatePolicy(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: PolicyDto,
  ) {
    const before = await this.policyView(id);
    await this.validatePolicy(dto);
    if (before.is_default && dto.is_default === false) {
      throw conflict(
        'Make another policy the default instead of unsetting this one.',
      );
    }
    // Existing tickets keep their stored deadlines; only new tickets use the change.
    await this.writePolicy(id, dto);
    const after = await this.policyView(id);
    await this.audit.log({
      action: 'sla_policy.updated',
      entityType: 'sla_policy',
      entityId: id,
      oldValues: before,
      newValues: after,
    });
    return { message: 'SLA policy updated successfully.', data: after };
  }

  // -------------------------------------------------------------- tracking
  @Get('sla/tracking')
  @RequirePermissions('sla.view')
  async tracking(
    @CurrentUser() user: AuthUser,
    @Query() q: TrackingQueryDto,
    @Req() req: Request,
  ) {
    const where = and(
      isNull(tickets.deletedAt),
      ticketScope(user),
      q.breached
        ? sql`(${slaTracking.firstResponseBreachedAt} is not null or ${slaTracking.resolutionBreachedAt} is not null)`
        : undefined,
      q.date_from ? gte(tickets.createdAt, new Date(q.date_from)) : undefined,
      q.date_to ? lte(tickets.createdAt, new Date(q.date_to)) : undefined,
    );
    const [rows, [{ total }]] = await Promise.all([
      this.db
        .select({
          t: tickets,
          status: ticketStatuses.code,
          number: tickets.ticketNumber,
        })
        .from(slaTracking)
        .innerJoin(tickets, eq(tickets.id, slaTracking.ticketId))
        .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
        .where(where)
        .orderBy(desc(tickets.createdAt), desc(tickets.id))
        .limit(q.per_page)
        .offset(offsetOf(q)),
      this.db
        .select({ total: sql<number>`count(*)::int` })
        .from(slaTracking)
        .innerJoin(tickets, eq(tickets.id, slaTracking.ticketId))
        .where(where),
    ]);
    const state = new Map(
      rows.map((r) => [
        r.t.id,
        {
          createdAt: r.t.createdAt,
          resolvedAt: r.t.resolvedAt,
          firstResponseAt: r.t.firstResponseAt,
          statusCode: r.status,
        },
      ]),
    );
    const views = await this.sla.viewFor([...state.keys()], state);
    const data = rows.map((r) => ({
      ticket_number: r.number,
      ...views.get(r.t.id)!,
    }));
    return paginated(
      req,
      'SLA tracking retrieved successfully.',
      data,
      total,
      q,
    );
  }

  @Get('sla/tracking/:ticketId')
  @RequirePermissions('sla.view')
  async trackingOf(
    @CurrentUser() user: AuthUser,
    @Param('ticketId', ParseIdPipe) ticketId: number,
  ) {
    const [row] = await this.db
      .select({ t: tickets, status: ticketStatuses.code })
      .from(tickets)
      .innerJoin(ticketStatuses, eq(ticketStatuses.id, tickets.statusId))
      .where(
        and(
          eq(tickets.id, ticketId),
          isNull(tickets.deletedAt),
          ticketScope(user),
        ),
      );
    if (!row) throw notFound('Ticket');
    const state = new Map([
      [
        row.t.id,
        {
          createdAt: row.t.createdAt,
          resolvedAt: row.t.resolvedAt,
          firstResponseAt: row.t.firstResponseAt,
          statusCode: row.status,
        },
      ],
    ]);
    const view = (await this.sla.viewFor([row.t.id], state)).get(row.t.id);
    if (!view) throw notFound('SLA tracking');
    return { message: 'SLA tracking retrieved successfully.', data: view };
  }
}
