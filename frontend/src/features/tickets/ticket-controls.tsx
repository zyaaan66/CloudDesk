"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/modal";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import {
  assignTicket,
  cancelTicket,
  changeTicketStatus,
  closeTicket,
  pauseTicketSla,
  reopenTicket,
  resolveTicket,
  resumeTicketSla,
  unassignTicket,
} from "@/services/tickets.service";
import { listTechnicians } from "@/services/users.service";
import type { TicketDetail } from "@/types/domain";
import { TextPromptDialog } from "./ticket-dialogs";

type Prompt = "resolve" | "reopen" | "cancel" | "pause" | null;

/**
 * The action buttons. Which ones exist is decided by the backend
 * (`allowed_actions`); the frontend never re-implements the status rules.
 */
export function TicketControls({ ticket, onChanged }: { ticket: TicketDetail; onChanged: () => void }) {
  const { can } = useAuth();
  const actions = new Set(ticket.allowed_actions);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [technicianId, setTechnicianId] = useState<number | "">("");
  const canPickTechnician = actions.has("assign") && can("users.view");
  const technicians = useApiQuery("ticket-technicians", (s) => listTechnicians(s), { enabled: canPickTechnician });

  const done = () => { setPrompt(null); setConfirmClose(false); onChanged(); };
  const opts = (message: string) => ({ successMessage: message, onSuccess: done });

  const assign = useMutation((id: number) => assignTicket(ticket.id, id), opts("Ticket assigned"));
  const unassign = useMutation(() => unassignTicket(ticket.id), opts("Ticket unassigned"));
  const status = useMutation((s: "in_progress" | "pending") => changeTicketStatus(ticket.id, { status: s }), opts("Status updated"));
  const resolve = useMutation((text: string) => resolveTicket(ticket.id, text), opts("Ticket resolved"));
  const close = useMutation(() => closeTicket(ticket.id), opts("Ticket closed"));
  const reopen = useMutation((reason: string) => reopenTicket(ticket.id, reason), opts("Ticket reopened"));
  const cancel = useMutation((reason: string) => cancelTicket(ticket.id, reason), opts("Ticket cancelled"));
  const pause = useMutation((reason: string) => pauseTicketSla(ticket.id, reason), opts("SLA paused"));
  const resume = useMutation(() => resumeTicketSla(ticket.id), opts("SLA resumed"));

  const busy = [assign, unassign, status, resolve, close, reopen, cancel, pause, resume].some((m) => m.pending);
  const paused = ticket.sla?.is_paused ?? false;
  const hasWorkflow = ["status:in_progress", "status:pending", "resolve", "close", "reopen", "cancel", "sla:pause", "sla:resume"].some((a) => actions.has(a));

  return (
    <SectionCard title="Ticket controls">
      {actions.has("assign") && (
        <div className="control-field">
          <span>Assigned technician</span>
          {canPickTechnician ? (
            <>
              <select value={technicianId} onChange={(e) => setTechnicianId(e.target.value ? Number(e.target.value) : "")} aria-label="Technician" disabled={busy}>
                <option value="">{ticket.assignee ? `Reassign (now ${ticket.assignee.name})` : "Select technician"}</option>
                {(technicians.data ?? []).filter((t) => t.id !== ticket.assignee?.id).map((t) => <option key={t.id} value={t.id}>{t.name} · {t.open_tickets} open</option>)}
              </select>
              <div style={{ display: "flex", gap: 6 }}>
                <Button variant="secondary" className="button-sm" disabled={technicianId === "" || busy} onClick={() => technicianId !== "" && void assign.run(technicianId)}>{ticket.assignee ? "Reassign" : "Assign"}</Button>
                {actions.has("unassign") && <Button variant="ghost" className="button-sm" disabled={busy} onClick={() => void unassign.run()}>Unassign</Button>}
              </div>
            </>
          ) : <strong className="control-value">{ticket.assignee?.name ?? "Unassigned"}</strong>}
        </div>
      )}
      {!actions.has("assign") && (
        <div className="control-field">
          <span>Assigned technician</span>
          <strong className="control-value">{ticket.assignee?.name ?? "Unassigned"}</strong>
        </div>
      )}
      {hasWorkflow && (
        <div className="control-field" style={{ gap: 8 }}>
          <span>Workflow</span>
          {actions.has("status:in_progress") && <Button variant="secondary" disabled={busy} onClick={() => void status.run("in_progress")}>{ticket.status.code === "pending" ? "Resume work" : "Start work"}</Button>}
          {actions.has("status:pending") && <Button variant="secondary" disabled={busy} onClick={() => void status.run("pending")}>Mark pending</Button>}
          {actions.has("resolve") && <Button disabled={busy} onClick={() => setPrompt("resolve")}>Resolve ticket</Button>}
          {actions.has("close") && <Button disabled={busy} onClick={() => setConfirmClose(true)}>Close ticket</Button>}
          {actions.has("reopen") && <Button variant="secondary" disabled={busy} onClick={() => setPrompt("reopen")}>Reopen ticket</Button>}
          {actions.has("sla:pause") && !paused && ticket.sla && <Button variant="secondary" disabled={busy} onClick={() => setPrompt("pause")}>Pause SLA</Button>}
          {actions.has("sla:resume") && paused && <Button variant="secondary" disabled={busy} onClick={() => void resume.run()}>Resume SLA</Button>}
          {actions.has("cancel") && <Button variant="danger" disabled={busy} onClick={() => setPrompt("cancel")}>Cancel ticket</Button>}
        </div>
      )}
      {!hasWorkflow && !actions.has("assign") && <div className="control-field"><span className="text-muted" style={{ fontSize: 10 }}>No actions are available for this ticket.</span></div>}

      <TextPromptDialog open={prompt === "resolve"} title="Resolve ticket" label="Resolution summary" placeholder="What fixed the problem?" confirmLabel="Resolve" maxLength={5000} pending={resolve.pending} onClose={() => setPrompt(null)} onSubmit={(t) => void resolve.run(t)} />
      <TextPromptDialog open={prompt === "reopen"} title="Reopen ticket" label="Reason" placeholder="Why does this ticket need more work?" confirmLabel="Reopen" pending={reopen.pending} onClose={() => setPrompt(null)} onSubmit={(t) => void reopen.run(t)} />
      <TextPromptDialog open={prompt === "cancel"} title="Cancel ticket" label="Reason" placeholder="Why is this ticket being cancelled?" confirmLabel="Cancel ticket" pending={cancel.pending} onClose={() => setPrompt(null)} onSubmit={(t) => void cancel.run(t)} />
      <TextPromptDialog open={prompt === "pause"} title="Pause SLA" label="Reason" placeholder="Why should the SLA clock stop?" confirmLabel="Pause SLA" pending={pause.pending} onClose={() => setPrompt(null)} onSubmit={(t) => void pause.run(t)} />
      <ConfirmDialog open={confirmClose} title="Close ticket" description="Closing confirms the problem is fixed. It can only be reopened within the allowed window." confirmLabel="Close ticket" pending={close.pending} onClose={() => setConfirmClose(false)} onConfirm={() => void close.run()} />
    </SectionCard>
  );
}
