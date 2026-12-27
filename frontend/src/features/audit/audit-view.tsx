"use client";

import { Calendar, ChevronDown, ChevronRight, FileClock } from "lucide-react";
import { Fragment, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, FetchingBar, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { useApiQuery } from "@/hooks/use-api-query";
import { cx, formatDateTime } from "@/lib/format";
import { auditActionLabel, humanize } from "@/lib/mappers";
import { listAuditLogs } from "@/services/audit.service";

const tone = (action: string) => (action.includes("created") ? "bg-emerald-50 text-emerald-700" : action.includes("resolved") || action.includes("closed") ? "bg-blue-50 text-blue-700" : action.includes("deleted") || action.includes("failed") ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700");

export function AuditView() {
  const [search, setSearch] = useState("");
  const [entity, setEntity] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<number | null>(null);
  const query = { page, per_page: 15, search: search || undefined, entity_type: entity || undefined, date_from: from || undefined, date_to: to ? `${to}T23:59:59.999Z` : undefined };
  const list = useApiQuery(`audit:${JSON.stringify(query)}`, (s) => listAuditLogs(query, s));
  const reset = (fn: () => void) => { fn(); setPage(1); };

  return (
    <PageMotion>
      <PageHeader eyebrow="SYSTEM" title="Audit Logs" description="A clear record of changes made across your CloudDesk workspace." />
      <SectionCard className="table-card">
        <div className="filter-bar">
          <SearchInput value={search} onChange={(v) => reset(() => setSearch(v))} placeholder="Search by action..." />
          <div className="filters">
            <label><FileClock size={15} /><select aria-label="Entity" value={entity} onChange={(e) => reset(() => setEntity(e.target.value))}><option value="">All entities</option>{["ticket", "asset", "user", "role", "department", "sla_policy", "setting", "knowledge_article", "report"].map((v) => <option key={v} value={v}>{humanize(v)}</option>)}</select></label>
            <label><Calendar size={15} /><input aria-label="From date" type="date" value={from} onChange={(e) => reset(() => setFrom(e.target.value))} style={{ border: 0, outline: 0, fontSize: 10, color: "#60736a" }} /></label>
            <label><Calendar size={15} /><input aria-label="To date" type="date" value={to} onChange={(e) => reset(() => setTo(e.target.value))} style={{ border: 0, outline: 0, fontSize: 10, color: "#60736a" }} /></label>
          </div>
        </div>
        <FetchingBar active={list.fetching && !!list.data} />
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <TableSkeleton rows={8} /> : list.data.rows.length === 0 ? <EmptyState icon={FileClock} title="No activity found" description="Try a different filter or date range." /> : (
          <>
            <div className="table-wrap"><table><thead><tr><th>Timestamp</th><th>User</th><th>Action</th><th>Entity</th><th>IP address</th><th /></tr></thead><tbody>
              {list.data.rows.map((log) => (
                <Fragment key={log.id}>
                  <tr onClick={() => setOpen(open === log.id ? null : log.id)}>
                    <td className="muted-cell">{formatDateTime(log.created_at)}</td>
                    <td><div className="person-cell"><Avatar name={log.actor?.name ?? "System"} seed={log.actor?.id ?? 0} /><strong>{log.actor?.name ?? "System"}</strong></div></td>
                    <td><span className={cx("badge", tone(log.action))}>{auditActionLabel(log.action)}</span> <span className="text-muted">{log.action}</span></td>
                    <td>{log.entity_type ? `${humanize(log.entity_type)}${log.entity_id ? ` #${log.entity_id}` : ""}` : "—"}</td>
                    <td className="muted-cell">{log.ip_address ?? "—"}</td>
                    <td>{open === log.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</td>
                  </tr>
                  {open === log.id && (
                    <tr style={{ cursor: "default" }}><td colSpan={6} style={{ whiteSpace: "normal", background: "#f8fbf9" }}>
                      <div className="form-grid" style={{ padding: 0 }}>
                        <div><strong style={{ fontSize: 10 }}>Before</strong><pre className="pre-wrap" style={{ fontSize: 9, margin: "4px 0 0" }}>{log.old_values ? JSON.stringify(log.old_values, null, 2) : "—"}</pre></div>
                        <div><strong style={{ fontSize: 10 }}>After</strong><pre className="pre-wrap" style={{ fontSize: 9, margin: "4px 0 0" }}>{log.new_values ? JSON.stringify(log.new_values, null, 2) : "—"}</pre></div>
                      </div>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody></table></div>
            <Pagination meta={list.data.meta} noun="entries" onPage={setPage} />
          </>
        )}
      </SectionCard>
    </PageMotion>
  );
}
