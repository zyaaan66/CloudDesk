"use client";

import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Gauge,
  Laptop,
  Plus,
  RefreshCw,
  Ticket as TicketIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { TicketTrendChart } from "@/components/charts/ticket-trend-chart";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Donut, KpiCard, PageHeader, PageMotion, ProgressBar, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState, KpiSkeleton, TableSkeleton } from "@/components/ui/feedback";
import { useAuth, useCurrentUser } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { roleLabel } from "@/lib/mappers";
import { getDashboardOverview, getTicketTrends } from "@/services/reports.service";
import { listTickets } from "@/services/tickets.service";

export function DashboardView() {
  const router = useRouter();
  const user = useCurrentUser();
  const { can } = useAuth();
  const [days, setDays] = useState(7);
  const staff = can("tickets.view_all");

  const overview = useApiQuery("dash-overview", (s) => getDashboardOverview(s));
  const trends = useApiQuery(`dash-trends:${days}`, (s) => getTicketTrends(days, s));
  const recent = useApiQuery("dash-recent", (s) => listTickets({ per_page: 5 }, s));

  const refresh = () => {
    overview.reload();
    trends.reload();
    recent.reload();
    toast.success("Dashboard refreshed");
  };

  const t = overview.data?.tickets;
  const compliance = t?.sla_compliance_percent ?? null;
  const primaryRole = user.roles[0] ? roleLabel(user.roles[0]) : "No role";
  const mineOpen = (t?.open ?? 0) + (t?.in_progress ?? 0);

  return (
    <PageMotion>
      <PageHeader
        eyebrow="OVERVIEW"
        title={staff ? "IT Operations Overview" : "My Service Desk Overview"}
        description={staff ? "Keep your service desk moving with a clear view of today's work." : "Track your requests and find answers without waiting on the service desk."}
        action={
          <div className="header-actions">
            <Button variant="secondary" icon={<RefreshCw size={16} />} onClick={refresh}>Refresh</Button>
            {can("tickets.create") && (
              <Button icon={<Plus size={17} />} onClick={() => router.push("/tickets/new")}>Create ticket</Button>
            )}
          </div>
        }
      />

      {overview.error ? (
        <div className="card" style={{ marginBottom: 16 }}><ErrorState error={overview.error} onRetry={overview.reload} /></div>
      ) : !t ? (
        <KpiSkeleton />
      ) : (
        <div className="kpi-grid">
          <KpiCard label="Visible tickets" value={String(t.total)} change="Current role view" icon={TicketIcon} tone="green" />
          <KpiCard label="Open tickets" value={String(t.open)} change="Needs attention" icon={AlertCircle} tone="blue" />
          <KpiCard label="In progress" value={String(t.in_progress)} change="Being worked on" icon={Activity} tone="amber" />
          <KpiCard label="Resolved" value={String(t.resolved)} change="Completed requests" icon={CheckCircle2} tone="teal" />
          <KpiCard label="Overdue" value={String(t.overdue)} change={t.overdue ? "Needs attention" : "No breaches"} trend={t.overdue ? "down" : "up"} icon={Clock3} tone="red" />
          <KpiCard label="SLA compliance" value={compliance === null ? "—" : `${compliance}%`} change={compliance === null ? "No resolved tickets yet" : "Of resolved tickets"} icon={Gauge} tone="violet" />
        </div>
      )}

      <div className="dashboard-grid">
        <div className="dashboard-main">
          <SectionCard
            title={staff ? "Ticket trends" : "My ticket activity"}
            action={
              <div className="chart-actions">
                <span className="legend"><i className="legend-opened" />Opened</span>
                <span className="legend"><i className="legend-resolved" />Resolved</span>
                <select
                  aria-label="Trend range"
                  value={days}
                  onChange={(e) => setDays(Number(e.target.value))}
                  style={{ height: 29, border: "1px solid #edf2ee", borderRadius: 7, background: "#f8faf8", color: "#687d72", fontSize: 9, padding: "0 6px" }}
                >
                  <option value={7}>Last 7 days</option>
                  <option value={14}>Last 14 days</option>
                  <option value={30}>Last 30 days</option>
                </select>
              </div>
            }
          >
            {trends.error ? <ErrorState error={trends.error} onRetry={trends.reload} /> : !trends.data ? <CardSkeleton height={190} /> : <TicketTrendChart points={trends.data.slice(-days)} />}
          </SectionCard>

          <SectionCard
            title="Recent tickets"
            action={<Link href={staff ? "/tickets" : "/tickets?view=my"} className="button button-ghost small-button">View all <ChevronRight size={14} /></Link>}
          >
            {recent.error ? (
              <ErrorState error={recent.error} onRetry={recent.reload} />
            ) : !recent.data ? (
              <TableSkeleton rows={5} />
            ) : recent.data.rows.length === 0 ? (
              <EmptyState icon={TicketIcon} title="No tickets yet" description="Tickets you can see will appear here." />
            ) : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Ticket</th><th>Requester</th><th>Priority</th><th>Status</th><th>SLA</th></tr></thead>
                  <tbody>
                    {recent.data.rows.map((ticket) => (
                      <tr key={ticket.id} onClick={() => router.push(`/tickets/${ticket.id}`)}>
                        <td>
                          <Link href={`/tickets/${ticket.id}`} className="ticket-link" onClick={(e) => e.stopPropagation()}><strong>{ticket.ticket_number}</strong></Link>
                          <span className="cell-subject">{ticket.title}</span>
                        </td>
                        <td><div className="person-cell"><Avatar name={ticket.requester.name} seed={ticket.requester.id} /><span>{ticket.requester.name}</span></div></td>
                        <td><PriorityBadge priority={ticket.priority.code} /></td>
                        <td><StatusBadge status={ticket.status.code} /></td>
                        <td>{ticket.sla ? <SlaBadge status={ticket.sla.status} /> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="dashboard-side">
          <SectionCard title="SLA summary">
            {!t ? <CardSkeleton height={110} /> : (
              <div className="summary-donut">
                <Donut value={compliance ?? 0} label="compliant" />
                <div className="summary-stats">
                  <div><i className="dot green-dot" /><span>Compliant</span><strong>{compliance === null ? "—" : `${compliance}%`}</strong></div>
                  <div><i className="dot red-dot" /><span>Overdue now</span><strong>{t.overdue}</strong></div>
                  <div><i className="dot blue-dot" /><span>Total</span><strong>{t.total}</strong></div>
                </div>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Quick menu">
            <div className="quick-menu">
              {can("tickets.create") && (
                <Link href="/tickets/new" style={{ textDecoration: "none" }}><span className="quick-icon green-bg"><Plus size={17} /></span><span>Create ticket</span><ChevronRight size={15} /></Link>
              )}
              {can("assets.view") && (
                <Link href="/assets" style={{ textDecoration: "none" }}><span className="quick-icon blue-bg"><Laptop size={17} /></span><span>View assets</span><ChevronRight size={15} /></Link>
              )}
              {can("knowledge.view") && (
                <Link href="/knowledge" style={{ textDecoration: "none" }}><span className="quick-icon amber-bg"><BookOpen size={17} /></span><span>Browse knowledge</span><ChevronRight size={15} /></Link>
              )}
            </div>
          </SectionCard>

          <SectionCard title="My profile">
            <div className="performance-row">
              <Avatar name={user.name} seed={user.id} />
              <div><strong>{user.name}</strong><span>{user.department?.name ?? primaryRole}</span></div>
              <span className="online-dot" />
            </div>
            <div className="performance-metrics">
              <div><span>{staff ? "Open workload" : "My open requests"}</span><strong>{t ? mineOpen : "—"}</strong></div>
              <div><span>Resolved</span><strong>{t ? t.resolved : "—"}</strong></div>
            </div>
            <div className="progress-label"><span>SLA compliance</span><strong>{compliance === null ? "—" : `${compliance}%`}</strong></div>
            <ProgressBar value={compliance ?? 0} />
          </SectionCard>
        </aside>
      </div>
    </PageMotion>
  );
}
