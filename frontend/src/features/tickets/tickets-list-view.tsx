"use client";

import { Filter, Plus, SlidersHorizontal, Ticket as TicketIcon, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, FetchingBar, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { useAuth, useCurrentUser } from "@/features/auth/auth-context";
import { useTicketPriorities } from "@/features/lookups/use-lookups";
import { useApiQuery } from "@/hooks/use-api-query";
import { formatDateTime } from "@/lib/format";
import { STATUS_LABEL } from "@/lib/mappers";
import { listTickets } from "@/services/tickets.service";
import type { TicketListQuery, TicketStatusCode } from "@/types/domain";

type View = "all" | "my" | "assigned" | "unassigned";
const STATUSES = Object.keys(STATUS_LABEL) as TicketStatusCode[];
const PER_PAGE = 10;

export function TicketsListView() {
  const router = useRouter();
  const user = useCurrentUser();
  const { can } = useAuth();
  const params = useSearchParams();
  const raw = params.get("view");
  const assigneeParam = Number(params.get("assignee"));
  const view: View = raw === "my" || raw === "assigned" || raw === "unassigned" ? raw : "all";

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<TicketStatusCode | "">("");
  const [priorityId, setPriorityId] = useState<number | "">("");
  const [page, setPage] = useState(1);
  const priorities = useTicketPriorities();

  // The view decides which real filter is sent; the backend still limits what
  // each role can see.
  const query: TicketListQuery = {
    page,
    per_page: PER_PAGE,
    search: search || undefined,
    status: status || undefined,
    priority_id: priorityId || undefined,
    requester_id: view === "my" ? user.id : undefined,
    assignee_id: view === "assigned" ? user.id : Number.isInteger(assigneeParam) && assigneeParam > 0 ? assigneeParam : undefined,
    unassigned: view === "unassigned" ? true : undefined,
  };
  const result = useApiQuery(`tickets:${JSON.stringify(query)}`, (s) => listTickets(query, s));

  const title = view === "my" ? "My Tickets" : view === "assigned" ? "My Assigned Tickets" : view === "unassigned" ? "Unassigned Tickets" : "All Tickets";
  const data = result.data;
  const reset = (fn: () => void) => { fn(); setPage(1); };

  return (
    <PageMotion>
      <PageHeader
        eyebrow="SERVICE DESK"
        title={title}
        description={data ? `${data.meta.total} tickets match this view.` : "Loading tickets…"}
        action={can("tickets.create") ? <Button icon={<Plus size={17} />} onClick={() => router.push("/tickets/new")}>Create ticket</Button> : undefined}
      />
      <SectionCard className="table-card">
        <div className="filter-bar">
          <SearchInput value={search} onChange={(v) => reset(() => setSearch(v))} placeholder="Search by number or subject..." />
          <div className="filters">
            <label>
              <Filter size={15} />
              <select aria-label="Status" value={status} onChange={(e) => reset(() => setStatus(e.target.value as TicketStatusCode | ""))}>
                <option value="">All statuses</option>
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </label>
            <label>
              <SlidersHorizontal size={15} />
              <select aria-label="Priority" value={priorityId} onChange={(e) => reset(() => setPriorityId(e.target.value ? Number(e.target.value) : ""))}>
                <option value="">All priorities</option>
                {(priorities.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </div>
        </div>
        <div className="active-filters">
          {search && <button onClick={() => reset(() => setSearch(""))}>Search: {search} <X size={13} /></button>}
          {status && <button onClick={() => reset(() => setStatus(""))}>{STATUS_LABEL[status]} <X size={13} /></button>}
          {priorityId !== "" && <button onClick={() => reset(() => setPriorityId(""))}>{priorities.data?.find((p) => p.id === priorityId)?.name} priority <X size={13} /></button>}
        </div>
        <FetchingBar active={result.fetching && !!data} />
        {result.error ? (
          <ErrorState error={result.error} onRetry={result.reload} />
        ) : !data ? (
          <TableSkeleton rows={8} />
        ) : data.rows.length === 0 ? (
          <EmptyState icon={TicketIcon} title="No tickets found" description="Try adjusting your search or filters." />
        ) : (
          <>
            <div className="table-wrap">
              <table className="wide-table">
                <thead><tr><th>Number</th><th>Subject</th><th>Requester</th><th>Department</th><th>Category</th><th>Priority</th><th>Status</th><th>Technician</th><th>Created</th><th>SLA</th></tr></thead>
                <tbody>
                  {data.rows.map((t) => (
                    <tr key={t.id} onClick={() => router.push(`/tickets/${t.id}`)}>
                      <td><Link href={`/tickets/${t.id}`} className="ticket-link" onClick={(e) => e.stopPropagation()}><strong>{t.ticket_number}</strong></Link></td>
                      <td><strong>{t.title}</strong></td>
                      <td><div className="person-cell"><Avatar name={t.requester.name} seed={t.requester.id} /><span>{t.requester.name}</span></div></td>
                      <td>{t.department?.name ?? "—"}</td>
                      <td>{t.category.name}</td>
                      <td><PriorityBadge priority={t.priority.code} /></td>
                      <td><StatusBadge status={t.status.code} /></td>
                      <td>{t.assignee?.name ?? "Unassigned"}</td>
                      <td>{formatDateTime(t.created_at)}</td>
                      <td>{t.sla ? <SlaBadge status={t.sla.status} /> : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={data.meta} noun="tickets" onPage={setPage} />
          </>
        )}
      </SectionCard>
    </PageMotion>
  );
}
