import { Inject, Injectable } from '@nestjs/common';
import { sql, SQL } from 'drizzle-orm';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';

export interface ReportFilters {
  date_from?: string;
  date_to?: string;
  department_id?: number;
  priority_id?: number;
  status?: string;
  technician_id?: number;
}

export type ReportType =
  'tickets' | 'sla' | 'assets' | 'technicians' | 'departments';
export const EXPORT_ROW_LIMIT = 10_000;

type Row = Record<string, unknown>;

@Injectable()
export class ReportsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  private async rows<T = Row>(query: SQL): Promise<T[]> {
    return (await this.db.execute(query)).rows as T[];
  }

  /** WHERE fragment shared by every ticket-based report (values are bound). */
  private where(f: ReportFilters): SQL {
    const parts: SQL[] = [sql`t.deleted_at is null`];
    if (f.date_from)
      parts.push(sql`t.created_at >= ${f.date_from}::timestamptz`);
    if (f.date_to) parts.push(sql`t.created_at <= ${f.date_to}::timestamptz`);
    if (f.department_id) parts.push(sql`t.department_id = ${f.department_id}`);
    if (f.priority_id) parts.push(sql`t.priority_id = ${f.priority_id}`);
    if (f.status) parts.push(sql`s.code = ${f.status}`);
    if (f.technician_id) parts.push(sql`t.assignee_id = ${f.technician_id}`);
    return sql.join(parts, sql` and `);
  }

  async tickets(f: ReportFilters, limit: number, offset: number) {
    const where = this.where(f);
    const from = sql`from tickets t join ticket_statuses s on s.id = t.status_id
      join ticket_priorities p on p.id = t.priority_id
      join ticket_categories c on c.id = t.category_id
      join departments d on d.id = t.department_id
      join users r on r.id = t.requester_id
      left join users a on a.id = t.assignee_id
      left join sla_tracking st on st.ticket_id = t.id`;
    const [summary] = await this.rows(sql`
      select count(*)::int as total,
        (count(*) filter (where s.code in ('open','assigned')))::int as open,
        (count(*) filter (where s.code in ('in_progress','pending')))::int as in_progress,
        (count(*) filter (where s.code in ('resolved','closed')))::int as resolved,
        (count(*) filter (where s.code = 'cancelled'))::int as cancelled,
        round((avg(extract(epoch from t.resolved_at - t.created_at) / 3600.0) filter (where t.resolved_at is not null))::numeric, 2)::float8 as avg_resolution_hours
      ${from} where ${where}`);
    const rows = await this.rows(sql`
      select t.ticket_number, t.title, s.code as status, p.code as priority, c.name as category,
        d.name as department, r.name as requester, a.name as assignee,
        t.created_at, t.first_response_at, t.resolved_at, t.closed_at,
        round((extract(epoch from t.resolved_at - t.created_at) / 3600.0)::numeric, 2)::float8 as resolution_hours,
        (st.first_response_breached_at is not null) as response_breached,
        (st.resolution_breached_at is not null) as resolution_breached
      ${from} where ${where}
      order by t.created_at desc, t.id desc limit ${limit} offset ${offset}`);
    return { summary, rows, total: (summary as { total: number }).total };
  }

  async sla(f: ReportFilters) {
    const where = this.where(f);
    const rows = await this.rows(sql`
      select p.code as priority, count(*)::int as tickets,
        (count(*) filter (where st.first_response_breached_at is not null))::int as response_breached,
        (count(*) filter (where st.resolution_breached_at is not null))::int as resolution_breached,
        round(100.0 * count(*) filter (where t.first_response_at is not null and st.first_response_breached_at is null)
          / nullif(count(*) filter (where t.first_response_at is not null), 0), 1)::float8 as response_compliance_percent,
        round(100.0 * count(*) filter (where t.resolved_at is not null and st.resolution_breached_at is null)
          / nullif(count(*) filter (where t.resolved_at is not null), 0), 1)::float8 as resolution_compliance_percent
      from sla_tracking st join tickets t on t.id = st.ticket_id
      join ticket_statuses s on s.id = t.status_id
      join ticket_priorities p on p.id = t.priority_id
      where ${where} group by p.code, p.level order by p.level`);
    return { summary: null, rows };
  }

  async assets() {
    const rows = await this.rows(sql`
      select c.name as category, a.status, a.condition, count(*)::int as assets
      from assets a join asset_categories c on c.id = a.category_id
      where a.deleted_at is null group by c.name, a.status, a.condition order by c.name, a.status, a.condition`);
    const expiring = await this.rows(sql`
      select a.asset_code, a.brand, a.model, a.warranty_expiration
      from assets a where a.deleted_at is null and a.status <> 'retired'
        and a.warranty_expiration between current_date and current_date + 60
      order by a.warranty_expiration limit 200`);
    const [summary] = await this.rows(sql`
      select count(*)::int as total,
        (count(*) filter (where status = 'assigned'))::int as assigned,
        (count(*) filter (where status = 'available'))::int as available,
        (count(*) filter (where status in ('maintenance','damaged')))::int as needs_attention
      from assets where deleted_at is null`);
    return {
      summary: { ...summary, warranty_expiring_60_days: expiring },
      rows,
    };
  }

  async technicians(f: ReportFilters) {
    const where = this.where({ ...f, technician_id: undefined });
    const rows = await this.rows(sql`
      select u.id as technician_id, u.name as technician,
        count(t.id)::int as tickets_assigned,
        (count(t.id) filter (where t.resolved_at is not null))::int as tickets_resolved,
        (count(t.id) filter (where s.code in ('assigned','in_progress','pending')))::int as open_now,
        round((avg(extract(epoch from t.resolved_at - t.created_at) / 3600.0) filter (where t.resolved_at is not null))::numeric, 2)::float8 as avg_resolution_hours,
        round(100.0 * count(t.id) filter (where t.resolved_at is not null and st.resolution_breached_at is null)
          / nullif(count(t.id) filter (where t.resolved_at is not null), 0), 1)::float8 as sla_compliance_percent
      from users u
      join tickets t on t.assignee_id = u.id
      join ticket_statuses s on s.id = t.status_id
      left join sla_tracking st on st.ticket_id = t.id
      where ${where}
      group by u.id, u.name order by tickets_resolved desc, u.name`);
    return { summary: null, rows };
  }

  async departments(f: ReportFilters) {
    const where = this.where({ ...f, department_id: undefined });
    const rows = await this.rows(sql`
      select d.id as department_id, d.name as department, count(t.id)::int as tickets,
        (count(t.id) filter (where s.code in ('open','assigned','in_progress','pending')))::int as open_now,
        (count(t.id) filter (where t.resolved_at is not null))::int as resolved,
        round((avg(extract(epoch from t.resolved_at - t.created_at) / 3600.0) filter (where t.resolved_at is not null))::numeric, 2)::float8 as avg_resolution_hours
      from departments d
      join tickets t on t.department_id = d.id
      join ticket_statuses s on s.id = t.status_id
      where ${where}
      group by d.id, d.name order by tickets desc, d.name`);
    return { summary: null, rows };
  }

  /** Rows of any report type for CSV export. */
  async forExport(type: ReportType, f: ReportFilters): Promise<Row[]> {
    switch (type) {
      case 'tickets':
        return (await this.tickets(f, EXPORT_ROW_LIMIT, 0)).rows;
      case 'sla':
        return (await this.sla(f)).rows;
      case 'assets':
        return (await this.assets()).rows;
      case 'technicians':
        return (await this.technicians(f)).rows;
      case 'departments':
        return (await this.departments(f)).rows;
    }
  }
}

/** CSV with a BOM (Excel) and protection against spreadsheet formula injection. */
export function toCsv(rows: Row[]): string {
  if (rows.length === 0) return '\uFEFF';
  const headers = Object.keys(rows[0]);
  const cell = (value: unknown): string => {
    if (value === null || value === undefined) return '';
    let text: string;
    if (value instanceof Date) text = value.toISOString();
    else if (typeof value === 'object') text = JSON.stringify(value);
    // eslint-disable-next-line @typescript-eslint/no-base-to-string
    else text = String(value);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = [headers.join(',')];
  for (const row of rows)
    lines.push(headers.map((h) => cell(row[h])).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
