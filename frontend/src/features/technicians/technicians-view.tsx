"use client";

import { ChevronRight, FileBarChart, Users } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader, PageMotion, ProgressBar, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/ui/feedback";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { percent } from "@/lib/format";
import { getTechnicianReport } from "@/services/reports.service";
import { listTechnicians } from "@/services/users.service";

export function TechniciansView() {
  const { can } = useAuth();
  const performanceOnly = useSearchParams().get("view") === "performance";
  const techs = useApiQuery("technicians", (s) => listTechnicians(s));
  const report = useApiQuery("technician-report", (s) => getTechnicianReport({}, s), { enabled: can("reports.view") });
  const stats = new Map((report.data?.rows ?? []).map((r) => [Number(r.technician_id), r]));
  const list = techs.data ?? [];
  const maxOpen = Math.max(1, ...list.map((t) => t.open_tickets));

  return (
    <PageMotion>
      <PageHeader
        eyebrow={performanceOnly ? "ANALYTICS" : "IT OPERATIONS"}
        title={performanceOnly ? "Technician Performance" : "Technicians"}
        description={performanceOnly ? "Compare productivity, resolution time, and SLA results across the team." : "Balance workloads and keep your support team focused on the right work."}
      />
      {techs.error ? <div className="card"><ErrorState error={techs.error} onRetry={techs.reload} /></div> : !techs.data ? <CardSkeleton height={200} /> : list.length === 0 ? (
        <div className="card"><EmptyState icon={Users} title="No technicians yet" description="Users with the technician role appear here." /></div>
      ) : (
        <>
          {!performanceOnly && (
            <div className="technician-grid">
              {list.map((tech) => {
                const s = stats.get(tech.id);
                return (
                  <div className="technician-card" key={tech.id}>
                    <div className="tech-card-top"><Avatar name={tech.name} seed={tech.id} className="large-avatar" /></div>
                    <h3>{tech.name}</h3>
                    <p>{tech.department?.name ?? tech.email}</p>
                    <div className="tech-stats">
                      <div><span>Open now</span><strong>{tech.open_tickets}</strong></div>
                      <div><span>Assigned</span><strong>{s ? s.tickets_assigned : "—"}</strong></div>
                      <div><span>Resolved</span><strong>{s ? s.tickets_resolved : "—"}</strong></div>
                    </div>
                    <div className="progress-label"><span>Share of team workload</span><strong>{Math.round((tech.open_tickets / maxOpen) * 100)}%</strong></div>
                    <ProgressBar value={(tech.open_tickets / maxOpen) * 100} />
                    {can("tickets.view_all") && <Link href={`/tickets?assignee=${tech.id}`} className="button button-secondary full-button">View tickets <ChevronRight size={14} /></Link>}
                  </div>
                );
              })}
            </div>
          )}
          {can("reports.view") && (
            <SectionCard title={performanceOnly ? "Team results" : "Team performance"} action={<span className="save-note"><FileBarChart size={14} /> From the technician report</span>}>
              {report.error ? <ErrorState error={report.error} onRetry={report.reload} /> : !report.data ? <CardSkeleton height={120} /> : report.data.rows.length === 0 ? (
                <EmptyState icon={FileBarChart} title="No report data" description="Results appear once tickets are assigned to technicians." />
              ) : (
                <div className="performance-table">
                  <div className="performance-table-head"><span>Technician</span><span>Resolved</span><span>Avg. resolution</span><span>SLA met</span><span>Open now</span></div>
                  {report.data.rows.map((r) => (
                    <div className="performance-table-row" key={r.technician_id}>
                      <div className="person-cell"><Avatar name={r.technician} seed={Number(r.technician_id)} /><strong>{r.technician}</strong></div>
                      <strong>{r.tickets_resolved}</strong>
                      <span>{r.avg_resolution_hours === null ? "—" : `${r.avg_resolution_hours} h`}</span>
                      <span className="green-text">{percent(r.sla_compliance_percent)}</span>
                      <strong>{r.open_now}</strong>
                    </div>
                  ))}
                </div>
              )}
            </SectionCard>
          )}
        </>
      )}
    </PageMotion>
  );
}
