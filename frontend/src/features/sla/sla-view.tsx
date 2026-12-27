"use client";

import { AlertCircle, CheckCircle2, Clock3, Gauge, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PriorityBadge, SlaBadge } from "@/components/ui/badges";
import { KpiCard, PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState, KpiSkeleton } from "@/components/ui/feedback";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { formatDateTime, formatMinutes, percent } from "@/lib/format";
import { getDashboardOverview, getSlaPerformance } from "@/services/reports.service";
import { listSlaPolicies, listSlaTracking } from "@/services/sla.service";
import type { PriorityCode, SlaPolicy } from "@/types/domain";
import { SlaPolicyDialog } from "./sla-policy-dialog";

export function SlaView() {
  const router = useRouter();
  const { can } = useAuth();
  const [editing, setEditing] = useState<SlaPolicy | null>(null);
  const policies = useApiQuery("sla-policies", (s) => listSlaPolicies(s));
  const perf = useApiQuery("sla-performance", (s) => getSlaPerformance(s));
  const overview = useApiQuery("sla-overview", (s) => getDashboardOverview(s), { enabled: can("dashboard.view") });
  const breaches = useApiQuery("sla-breaches", (s) => listSlaTracking({ breached: true, per_page: 6 }, s));
  const byPriority = new Map((perf.data ?? []).map((r) => [r.priority, r]));
  const t = overview.data?.tickets;

  return (
    <PageMotion>
      <PageHeader eyebrow="IT OPERATIONS" title="SLA Management" description="Keep response and resolution commitments visible across the service desk." />
      {overview.error ? null : !t ? <KpiSkeleton count={4} /> : (
        <div className="kpi-grid compact">
          <KpiCard label="Overall compliance" value={percent(t.sla_compliance_percent)} change="Of resolved tickets" icon={Gauge} tone="green" />
          <KpiCard label="Tickets in view" value={String(t.total)} change="All statuses" icon={CheckCircle2} tone="blue" />
          <KpiCard label="Overdue now" value={String(t.overdue)} change={t.overdue ? "Needs attention" : "No breaches"} icon={Clock3} tone="amber" trend={t.overdue ? "down" : "up"} />
          <KpiCard label="Breached (listed)" value={String(breaches.data?.meta.total ?? "—")} change="Recorded breaches" icon={AlertCircle} tone="red" trend={breaches.data?.meta.total ? "down" : "up"} />
        </div>
      )}
      <div className="two-column">
        <SectionCard title="SLA policies">
          {policies.error ? <ErrorState error={policies.error} onRetry={policies.reload} /> : !policies.data ? <CardSkeleton height={160} /> : policies.data.length === 0 ? (
            <EmptyState icon={Gauge} title="No SLA policies" description="Policies define the response and resolution targets per priority." />
          ) : policies.data.map((policy) => (
            <div key={policy.id}>
              <div className="card-heading" style={{ paddingTop: 14 }}>
                <h2 style={{ fontSize: 12 }}>{policy.name} {policy.is_default && <span className="badge neutral">Default</span>} {!policy.is_active && <span className="badge neutral">Inactive</span>}</h2>
                {can("sla.manage") && <button className="row-menu" aria-label={`Edit ${policy.name}`} onClick={() => setEditing(policy)}><Pencil size={15} /></button>}
              </div>
              <div className="table-wrap" style={{ paddingTop: 4 }}>
                <table>
                  <thead><tr><th>Priority</th><th>Response time</th><th>Resolution time</th><th>Resolution compliance</th></tr></thead>
                  <tbody>
                    {policy.priorities.map((p) => {
                      const r = byPriority.get(p.priority.code);
                      return (
                        <tr key={p.priority_id} style={{ cursor: "default" }}>
                          <td><PriorityBadge priority={p.priority.code as PriorityCode} /></td>
                          <td><strong>{formatMinutes(p.response_target_minutes)}</strong></td>
                          <td>{formatMinutes(p.resolution_target_minutes)}</td>
                          <td>{r?.resolution_compliance_percent == null ? <span className="text-muted">No data</span> : <div className="compliance-cell"><strong>{r.resolution_compliance_percent}%</strong><div className="mini-progress"><span style={{ width: `${r.resolution_compliance_percent}%` }} /></div></div>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </SectionCard>
        <SectionCard title="Recent breaches" action={<Link href="/tickets" className="button button-ghost small-button">All tickets</Link>}>
          {breaches.error ? <ErrorState error={breaches.error} onRetry={breaches.reload} /> : !breaches.data ? <CardSkeleton height={160} /> : breaches.data.rows.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="No breaches" description="No ticket has missed its SLA target." />
          ) : (
            <div className="breach-list">
              {breaches.data.rows.map((row) => (
                <button key={row.ticket_id} onClick={() => router.push(`/tickets/${row.ticket_id}`)}>
                  <span className="breach-icon"><AlertCircle size={16} /></span>
                  <span><strong>{row.ticket_number}</strong><small>{row.resolution_breached_at ? "Resolution target missed" : "Response target missed"}</small></span>
                  <span className="breach-time">{formatDateTime(row.resolution_breached_at ?? row.first_response_breached_at)}</span>
                  <SlaBadge status={row.status} />
                </button>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
      {editing && <SlaPolicyDialog policy={editing} onClose={() => setEditing(null)} onSaved={policies.reload} />}
    </PageMotion>
  );
}
