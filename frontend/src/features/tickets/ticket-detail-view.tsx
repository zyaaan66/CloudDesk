"use client";

import { ChevronLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { PriorityBadge, SlaBadge, StatusBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { Donut, PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { CardSkeleton, EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { formatDateTime } from "@/lib/format";
import { getTicket, listHistory } from "@/services/tickets.service";
import type { TicketDetail } from "@/types/domain";
import { TicketAttachments } from "./ticket-attachments";
import { TicketControls } from "./ticket-controls";
import { TicketConversation } from "./ticket-conversation";
import { EditTicketDialog } from "./ticket-dialogs";

function SlaCard({ ticket }: { ticket: TicketDetail }) {
  const sla = ticket.sla;
  if (!sla) {
    return <SectionCard title="SLA status"><div className="sla-detail"><p>No SLA applies to this ticket.</p></div></SectionCard>;
  }
  // Only what the backend decided is shown; nothing is recalculated here.
  const color = sla.status === "breached" ? "#DC2626" : sla.status === "at_risk" ? "#D97706" : "#0EA5E9";
  const value = sla.status === "met" || sla.status === "on_track" ? 100 : sla.status === "at_risk" ? 68 : sla.status === "breached" ? 28 : 50;
  return (
    <SectionCard title="SLA status">
      <div className="sla-detail">
        <Donut value={value} label={sla.status === "breached" ? "breached" : sla.status.replace("_", " ")} color={color} />
        <div>
          <SlaBadge status={sla.status} />
          <p>{sla.status === "met" ? "This ticket was resolved within its service target." : sla.status === "breached" ? "The service target was missed." : sla.status === "paused" ? "The SLA clock is paused." : "Within the agreed service target so far."}</p>
        </div>
      </div>
      <div className="detail-fields" style={{ gridTemplateColumns: "1fr", padding: "14px 20px 20px" }}>
        <div><span>First response due</span><strong>{formatDateTime(sla.first_response_due_at)}{sla.first_response_breached_at && " · breached"}</strong></div>
        <div><span>Resolution due</span><strong>{formatDateTime(sla.resolution_due_at)}{sla.resolution_breached_at && " · breached"}</strong></div>
        {sla.paused_business_minutes > 0 && <div><span>Paused (business minutes)</span><strong>{sla.paused_business_minutes}</strong></div>}
      </div>
    </SectionCard>
  );
}

function Timeline({ ticketId, version }: { ticketId: number; version: number }) {
  const history = useApiQuery(`ticket-history:${ticketId}:${version}`, (s) => listHistory(ticketId, s));
  return (
    <SectionCard title="Activity timeline">
      {history.error ? <ErrorState error={history.error} onRetry={history.reload} /> : !history.data ? <TableSkeleton rows={3} /> : history.data.length === 0 ? (
        <EmptyState icon={Pencil} title="No activity yet" description="Changes to this ticket will be listed here." />
      ) : (
        <div className="timeline">
          {history.data.map((entry, index) => (
            <div key={entry.id}>
              <i className={`timeline-dot ${index === 0 ? "green-dot" : "blue-dot"}`} />
              <span><strong>{entry.description}</strong><small>{entry.actor ? `${entry.actor.name} · ` : ""}{formatDateTime(entry.created_at)}</small></span>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

export function TicketDetailView({ id }: { id: number }) {
  const { can } = useAuth();
  const [version, setVersion] = useState(0);
  const [editing, setEditing] = useState(false);
  const ticketQuery = useApiQuery(`ticket:${id}`, (s) => getTicket(id, s));
  const { reload } = ticketQuery;

  // Every change re-reads the ticket and its timeline from the server.
  const refresh = () => { reload(); setVersion((v) => v + 1); };

  if (ticketQuery.error) {
    const notFound = ticketQuery.error.status === 404;
    return (
      <PageMotion>
        <Link href="/tickets" className="back-link"><ChevronLeft size={16} /> Back to tickets</Link>
        <div className="card">
          {notFound ? <EmptyState icon={Pencil} title="Ticket not found" description="It may have been removed, or you may not have access to it." /> : <ErrorState error={ticketQuery.error} onRetry={reload} />}
        </div>
      </PageMotion>
    );
  }
  const ticket = ticketQuery.data;
  if (!ticket) {
    return <PageMotion><CardSkeleton height={320} /></PageMotion>;
  }

  const actions = new Set(ticket.allowed_actions);

  return (
    <PageMotion>
      <Link href="/tickets" className="back-link"><ChevronLeft size={16} /> Back to tickets</Link>
      <PageHeader
        eyebrow={`${ticket.ticket_number} / TICKET DETAIL`}
        title={ticket.title}
        description={`Created ${formatDateTime(ticket.created_at)} by ${ticket.requester.name}`}
        action={actions.has("update") ? <div className="header-actions"><Button variant="secondary" icon={<Pencil size={15} />} onClick={() => setEditing(true)}>Edit ticket</Button></div> : undefined}
      />
      <div className="detail-layout">
        <div className="detail-main">
          <SectionCard>
            <div className="ticket-overview">
              <div>
                <span className="ticket-id">{ticket.ticket_number}</span>
                <h2>{ticket.title}</h2>
                <div className="ticket-meta">
                  <StatusBadge status={ticket.status.code} />
                  <PriorityBadge priority={ticket.priority.code} />
                  {ticket.sla && <SlaBadge status={ticket.sla.status} />}
                </div>
              </div>
            </div>
            <div className="detail-description"><p className="pre-wrap">{ticket.description}</p></div>
            {ticket.resolution_summary && (
              <div className="detail-description" style={{ background: "#EAF3FE" }}><p className="pre-wrap"><strong>Resolution: </strong>{ticket.resolution_summary}</p></div>
            )}
            <div className="detail-fields">
              <div><span>Requester</span><div className="person-cell"><Avatar name={ticket.requester.name} seed={ticket.requester.id} /><strong>{ticket.requester.name}</strong></div></div>
              <div><span>Department</span><strong>{ticket.department?.name ?? "—"}</strong></div>
              <div><span>Category</span><strong>{ticket.category.name}</strong></div>
              <div><span>Created</span><strong>{formatDateTime(ticket.created_at)}</strong></div>
              {ticket.asset && <div><span>Asset</span><strong>{ticket.asset.asset_code}</strong></div>}
              {ticket.reopen_count > 0 && <div><span>Reopened</span><strong>{ticket.reopen_count}×</strong></div>}
            </div>
          </SectionCard>
          <TicketConversation ticketId={ticket.id} canComment={actions.has("comment")} onChanged={refresh} />
          {can("tickets.attachments") && <TicketAttachments ticketId={ticket.id} canModify={ticket.status.code !== "closed" && ticket.status.code !== "cancelled"} />}
        </div>
        <aside className="detail-side">
          <TicketControls ticket={ticket} onChanged={refresh} />
          <SlaCard ticket={ticket} />
          <Timeline ticketId={ticket.id} version={version} />
        </aside>
      </div>
      {editing && <EditTicketDialog ticket={ticket} open={editing} onClose={() => setEditing(false)} onSaved={refresh} />}
    </PageMotion>
  );
}
