"use client";

import { format, subDays } from "date-fns";
import { Building2, Calendar, Download, FileBarChart, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Donut, PageHeader, PageMotion, ProgressBar, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { useAuth } from "@/features/auth/auth-context";
import { toApiError, useApiQuery } from "@/hooks/use-api-query";
import { cx, formatDateTime, percent } from "@/lib/format";
import { priorityLabel, statusLabel } from "@/lib/mappers";
import {
  exportReport,
  getDashboardOverview,
  getDepartmentReport,
  getTechnicianReport,
  getTicketReport,
  getTicketStatistics,
  getTicketTrends,
  type ExportType,
} from "@/services/reports.service";
import { listDepartments, listTechnicians } from "@/services/users.service";

const PERIODS = [{ label: "Last 30 days", days: 30 }, { label: "Last 90 days", days: 90 }, { label: "Last 365 days", days: 365 }] as const;
const DOTS = ["green-dot", "blue-dot", "amber-dot", "red-dot", "slate-dot"];
const COLORS = ["#0EA5E9", "#2563eb", "#d97706", "#dc2626", "#94a3b8"];

export function ReportsView() {
  const { can } = useAuth();
  const [days, setDays] = useState<number>(30);
  const [departmentId, setDepartmentId] = useState<number | "">("");
  const [technicianId, setTechnicianId] = useState<number | "">("");
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState<ExportType | null>(null);

  const filters = useMemo(() => ({
    date_from: format(subDays(new Date(), days), "yyyy-MM-dd"),
    date_to: format(new Date(), "yyyy-MM-dd"),
    department_id: departmentId || undefined,
    technician_id: technicianId || undefined,
  }), [days, departmentId, technicianId]);
  const key = JSON.stringify(filters);

  const departments = useApiQuery("report-departments-lookup", (s) => listDepartments({ per_page: 100 }, s), { enabled: can("departments.view") });
  const technicians = useApiQuery("report-technicians-lookup", (s) => listTechnicians(s), { enabled: can("users.view") });
  const byDepartment = useApiQuery(`rep-dept:${key}`, (s) => getDepartmentReport(filters, s));
  const byTechnician = useApiQuery(`rep-tech:${key}`, (s) => getTechnicianReport(filters, s));
  const trends = useApiQuery(`rep-trend:${days}`, (s) => getTicketTrends(Math.min(days, 180), s));
  const stats = useApiQuery("rep-stats", (s) => getTicketStatistics(s));
  const overview = useApiQuery("rep-overview", (s) => getDashboardOverview(s));
  const tickets = useApiQuery(`rep-tickets:${key}:${page}`, (s) => getTicketReport({ ...filters, page, per_page: 10 }, s));

  const setFilter = (fn: () => void) => { fn(); setPage(1); };
  const deptRows = byDepartment.data?.rows ?? [];
  const maxDept = Math.max(1, ...deptRows.map((r) => r.tickets));
  const categories = (stats.data?.by_category ?? []).slice().sort((a, b) => b.count - a.count);
  const catTotal = categories.reduce((a, c) => a + c.count, 0);
  const techRows = byTechnician.data?.rows ?? [];
  const avgHours = (() => {
    const values = techRows.map((r) => r.avg_resolution_hours).filter((v): v is number => v !== null);
    return values.length ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10 : null;
  })();
  const trendData = (trends.data ?? []).map((p) => ({ day: p.date.slice(5), Created: p.created, Resolved: p.resolved }));

  const download = async (type: ExportType) => {
    setExporting(type);
    try {
      const { blob, filename } = await exportReport(type, filters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename; a.click();
      URL.revokeObjectURL(url);
      toast.success(`${filename} downloaded`);
    } catch (caught) { toast.error(toApiError(caught).message); }
    finally { setExporting(null); }
  };

  return (
    <PageMotion>
      <PageHeader
        eyebrow="ANALYTICS"
        title="Reports"
        description="Understand demand, response times, and service desk health at a glance."
        action={can("reports.export") ? (
          <div className="header-actions">
            {(["tickets", "sla", "technicians", "departments", "assets"] as ExportType[]).map((t) => (
              <Button key={t} variant="secondary" className="button-sm" icon={<Download size={14} />} disabled={exporting !== null} onClick={() => void download(t)}>{exporting === t ? "…" : t[0].toUpperCase() + t.slice(1)} CSV</Button>
            ))}
          </div>
        ) : undefined}
      />
      <div className="report-filters">
        <label><Calendar size={15} /><select aria-label="Period" value={days} onChange={(e) => setFilter(() => setDays(Number(e.target.value)))}>{PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}</select></label>
        {can("departments.view") && <label><Building2 size={15} /><select aria-label="Department" value={departmentId} onChange={(e) => setFilter(() => setDepartmentId(e.target.value ? Number(e.target.value) : ""))}><option value="">All departments</option>{(departments.data?.rows ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        {can("users.view") && <label><Users size={15} /><select aria-label="Technician" value={technicianId} onChange={(e) => setFilter(() => setTechnicianId(e.target.value ? Number(e.target.value) : ""))}><option value="">All technicians</option>{(technicians.data ?? []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>}
      </div>

      <div className="report-grid">
        <SectionCard title="Tickets by department" className="report-chart">
          {byDepartment.error ? <ErrorState error={byDepartment.error} onRetry={byDepartment.reload} /> : !byDepartment.data ? <CardSkeleton height={160} /> : deptRows.length === 0 ? <EmptyState icon={FileBarChart} title="No data" description="No tickets match these filters." /> : (
            <div className="horizontal-bars">
              {deptRows.map((r) => (
                <div key={r.department_id}><div><span>{r.department}</span><strong>{r.tickets}</strong></div><ProgressBar value={(r.tickets / maxDept) * 100} /></div>
              ))}
            </div>
          )}
        </SectionCard>
        <SectionCard title={`Ticket flow · last ${Math.min(days, 180)} days`} className="report-chart">
          {trends.error ? <ErrorState error={trends.error} onRetry={trends.reload} /> : !trends.data ? <CardSkeleton height={160} /> : (
            <div style={{ height: 200, padding: "16px 12px 8px" }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ left: -24, right: 8, top: 4 }}>
                  <CartesianGrid vertical={false} stroke="#edf2ee" />
                  <XAxis dataKey="day" tick={{ fontSize: 8, fill: "#a0ada6" }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 8, fill: "#a0ada6" }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ border: "1px solid #e2ebe5", borderRadius: 9, fontSize: 10 }} />
                  <Line type="monotone" dataKey="Created" stroke="#2F5F94" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="Resolved" stroke="#0EA5E9" strokeWidth={3} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Top categories" className="report-chart">
          {stats.error ? <ErrorState error={stats.error} onRetry={stats.reload} /> : !stats.data ? <CardSkeleton height={160} /> : catTotal === 0 ? <EmptyState icon={FileBarChart} title="No data" description="Categories appear once tickets exist." /> : (
            <div className="category-donut">
              <Donut value={Math.round((categories[0].count / catTotal) * 100)} label={categories[0].label} color={COLORS[0]} />
              <div className="category-legend">
                {categories.slice(0, 5).map((c, i) => <div key={c.label}><i className={cx("dot", DOTS[i])} /><span>{c.label}</span><strong>{Math.round((c.count / catTotal) * 100)}%</strong></div>)}
              </div>
            </div>
          )}
        </SectionCard>
        <SectionCard title="Key metrics" className="report-chart">
          {overview.error ? <ErrorState error={overview.error} onRetry={overview.reload} /> : !overview.data ? <CardSkeleton height={160} /> : (
            <div className="metric-list">
              {[["SLA compliance", percent(overview.data.tickets.sla_compliance_percent), "Resolved tickets"], ["Avg. resolution", avgHours === null ? "—" : `${avgHours}h`, "Across technicians (filtered)"], ["Resolved", String(overview.data.tickets.resolved), "Resolved + closed"], ["Overdue now", String(overview.data.tickets.overdue), "Open and breached"]].map(([label, value, note]) => (
                <div key={label}><span>{label}</span><strong>{value}</strong><small>{note}</small></div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <SectionCard title="Ticket report" className="table-card">
        {tickets.error ? <ErrorState error={tickets.error} onRetry={tickets.reload} /> : !tickets.data ? <TableSkeleton rows={6} /> : tickets.data.rows.length === 0 ? <EmptyState icon={FileBarChart} title="No tickets" description="No tickets were created in this period." /> : (
          <>
            <div className="table-wrap"><table className="wide-table"><thead><tr><th>Number</th><th>Subject</th><th>Status</th><th>Priority</th><th>Department</th><th>Assignee</th><th>Created</th><th>Resolution (h)</th><th>SLA</th></tr></thead><tbody>
              {tickets.data.rows.map((r) => (
                <tr key={r.ticket_number} style={{ cursor: "default" }}>
                  <td><strong className="ticket-link">{r.ticket_number}</strong></td><td>{r.title}</td><td>{statusLabel(r.status)}</td><td>{priorityLabel(r.priority)}</td>
                  <td>{r.department ?? "—"}</td><td>{r.assignee ?? "—"}</td><td>{formatDateTime(r.created_at)}</td><td>{r.resolution_hours ?? "—"}</td>
                  <td>{r.response_breached || r.resolution_breached ? <span className="badge bg-red-50 text-red-700">Breached</span> : <span className="badge bg-emerald-50 text-emerald-700">OK</span>}</td>
                </tr>
              ))}
            </tbody></table></div>
            <Pagination meta={tickets.data.meta} noun="tickets" onPage={setPage} />
          </>
        )}
      </SectionCard>
    </PageMotion>
  );
}
