import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { sql, SQL } from 'drizzle-orm';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import {
  CurrentUser,
  RequirePermissions,
} from '../../common/auth/decorators.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';

class TrendQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(180) days: number =
    30;
}
class LimitQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit: number =
    20;
}

const LIVE = sql`s.code in ('open','assigned','in_progress','pending')`;

/** Every dashboard figure is limited to the tickets the user may see. */
function scope(user: AuthUser): SQL {
  return can(user, 'tickets.view_all')
    ? sql`true`
    : sql`(t.requester_id = ${user.id} or t.assignee_id = ${user.id})`;
}

@Controller('dashboard')
@RequirePermissions('dashboard.view')
export class DashboardController {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  private async rows<T>(query: SQL): Promise<T[]> {
    return (await this.db.execute(query)).rows as T[];
  }

  private assetScope(user: AuthUser): SQL {
    return can(user, 'assets.view')
      ? sql`true`
      : sql`exists (select 1 from asset_assignments aa where aa.asset_id = a.id and aa.user_id = ${user.id} and aa.returned_at is null)`;
  }

  @Get('overview')
  async overview(@CurrentUser() user: AuthUser) {
    const [counts] = await this.rows<Record<string, number | null>>(sql`
      select count(*)::int as total,
        (count(*) filter (where s.code in ('open','assigned')))::int as open,
        (count(*) filter (where s.code in ('in_progress','pending')))::int as in_progress,
        (count(*) filter (where s.code in ('resolved','closed')))::int as resolved,
        (count(*) filter (where s.code = 'cancelled'))::int as cancelled,
        (count(*) filter (where ${LIVE} and (st.first_response_breached_at is not null or st.resolution_breached_at is not null)))::int as overdue,
        round(100.0 * count(*) filter (where t.resolved_at is not null and st.resolution_breached_at is null)
          / nullif(count(*) filter (where t.resolved_at is not null and st.id is not null), 0), 1)::float8 as sla_compliance_percent
      from tickets t join ticket_statuses s on s.id = t.status_id
      left join sla_tracking st on st.ticket_id = t.id
      where t.deleted_at is null and ${scope(user)}`);
    const assetWhere = this.assetScope(user);
    const assetRows = await this.rows<{ status: string; count: number }>(sql`
      select a.status, count(*)::int as count from assets a
      where a.deleted_at is null and ${assetWhere} group by a.status`);
    return {
      message: 'Dashboard overview retrieved successfully.',
      data: {
        tickets: counts,
        assets: Object.fromEntries(assetRows.map((r) => [r.status, r.count])),
      },
    };
  }

  @Get('ticket-statistics')
  async ticketStatistics(@CurrentUser() user: AuthUser) {
    const by = (join: SQL, label: SQL) =>
      this.rows<{ label: string; count: number }>(sql`
        select ${label} as label, count(*)::int as count
        from tickets t join ticket_statuses s on s.id = t.status_id ${join}
        where t.deleted_at is null and ${scope(user)} group by 1 order by 2 desc, 1`);
    const [byStatus, byPriority, byCategory] = await Promise.all([
      by(sql``, sql`s.code`),
      by(sql`join ticket_priorities p on p.id = t.priority_id`, sql`p.code`),
      by(sql`join ticket_categories c on c.id = t.category_id`, sql`c.name`),
    ]);
    return {
      message: 'Ticket statistics retrieved successfully.',
      data: {
        by_status: byStatus,
        by_priority: byPriority,
        by_category: byCategory,
      },
    };
  }

  @Get('ticket-trends')
  async ticketTrends(@CurrentUser() user: AuthUser, @Query() q: TrendQuery) {
    const data = await this.rows<{
      date: string;
      created: number;
      resolved: number;
    }>(sql`
      with days as (
        select generate_series((now() at time zone 'utc')::date - (${q.days}::int - 1), (now() at time zone 'utc')::date, interval '1 day')::date as d)
      select to_char(days.d, 'YYYY-MM-DD') as date,
        (select count(*)::int from tickets t where t.deleted_at is null and ${scope(user)}
           and (t.created_at at time zone 'utc')::date = days.d) as created,
        (select count(*)::int from tickets t where t.deleted_at is null and ${scope(user)}
           and t.resolved_at is not null and (t.resolved_at at time zone 'utc')::date = days.d) as resolved
      from days order by days.d`);
    return { message: 'Ticket trends retrieved successfully.', data };
  }

  @Get('asset-statistics')
  async assetStatistics(@CurrentUser() user: AuthUser) {
    const where = this.assetScope(user);
    const [byStatus, byCondition, byCategory, [warranty]] = await Promise.all([
      this.rows<{ label: string; count: number }>(
        sql`select a.status as label, count(*)::int as count from assets a where a.deleted_at is null and ${where} group by 1 order by 2 desc`,
      ),
      this.rows<{ label: string; count: number }>(
        sql`select a.condition as label, count(*)::int as count from assets a where a.deleted_at is null and ${where} group by 1 order by 2 desc`,
      ),
      this.rows<{ label: string; count: number }>(
        sql`select c.name as label, count(*)::int as count from assets a join asset_categories c on c.id = a.category_id where a.deleted_at is null and ${where} group by 1 order by 2 desc`,
      ),
      this.rows<{ count: number }>(
        sql`select count(*)::int as count from assets a where a.deleted_at is null and ${where} and a.status <> 'retired' and a.warranty_expiration between current_date and current_date + 30`,
      ),
    ]);
    return {
      message: 'Asset statistics retrieved successfully.',
      data: {
        by_status: byStatus,
        by_condition: byCondition,
        by_category: byCategory,
        warranty_expiring_30_days: warranty.count,
      },
    };
  }

  @Get('sla-performance')
  async slaPerformance(@CurrentUser() user: AuthUser) {
    const rows = await this.rows<Record<string, unknown>>(sql`
      select p.code as priority, count(*)::int as tickets,
        (count(*) filter (where st.first_response_breached_at is not null))::int as response_breached,
        (count(*) filter (where st.resolution_breached_at is not null))::int as resolution_breached,
        round(100.0 * count(*) filter (where t.first_response_at is not null and st.first_response_breached_at is null)
          / nullif(count(*) filter (where t.first_response_at is not null), 0), 1)::float8 as response_compliance_percent,
        round(100.0 * count(*) filter (where t.resolved_at is not null and st.resolution_breached_at is null)
          / nullif(count(*) filter (where t.resolved_at is not null), 0), 1)::float8 as resolution_compliance_percent
      from sla_tracking st join tickets t on t.id = st.ticket_id
      join ticket_priorities p on p.id = t.priority_id
      where t.deleted_at is null and ${scope(user)}
      group by p.code, p.level order by p.level`);
    return { message: 'SLA performance retrieved successfully.', data: rows };
  }

  @Get('recent-activities')
  async recentActivities(
    @CurrentUser() user: AuthUser,
    @Query() q: LimitQuery,
  ) {
    const rows = await this.rows<Record<string, unknown>>(sql`
      select h.id, h.action, h.description, h.created_at, t.id as ticket_id, t.ticket_number,
        u.id as actor_id, u.name as actor_name
      from ticket_histories h join tickets t on t.id = h.ticket_id
      left join users u on u.id = h.actor_id
      where t.deleted_at is null and ${scope(user)}
      order by h.created_at desc, h.id desc limit ${q.limit}`);
    return { message: 'Recent activities retrieved successfully.', data: rows };
  }
}
