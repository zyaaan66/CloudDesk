import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type {
  CreateTicketInput,
  TicketAttachment,
  TicketComment,
  TicketDetail,
  TicketHistoryEntry,
  TicketListItem,
  TicketListQuery,
  TicketSlaDetail,
} from "@/types/domain";
import { toPage, type Page } from "./page";

export async function listTickets(
  query: TicketListQuery,
  signal?: AbortSignal,
): Promise<Page<TicketListItem>> {
  const body = await apiRequest<TicketListItem[]>(
    `/tickets${queryString({ ...query })}`,
    { signal },
  );
  return toPage(body);
}

export async function getTicket(
  id: number,
  signal?: AbortSignal,
): Promise<TicketDetail> {
  return (await apiRequest<TicketDetail>(`/tickets/${id}`, { signal })).data;
}

export async function createTicket(
  input: CreateTicketInput,
): Promise<TicketDetail> {
  return (
    await apiRequest<TicketDetail>("/tickets", { method: "POST", body: input })
  ).data;
}

export async function updateTicket(
  id: number,
  input: Partial<
    Pick<CreateTicketInput, "title" | "description" | "category_id" | "priority_id" | "asset_id">
  >,
): Promise<TicketDetail> {
  return (
    await apiRequest<TicketDetail>(`/tickets/${id}`, {
      method: "PUT",
      body: input,
    })
  ).data;
}

/** Manual moves only: assigned→in_progress, in_progress⇄pending. */
export async function changeTicketStatus(
  id: number,
  input: { status: "in_progress" | "pending"; reason?: string },
): Promise<TicketDetail> {
  return (
    await apiRequest<TicketDetail>(`/tickets/${id}/status`, {
      method: "PATCH",
      body: input,
    })
  ).data;
}

async function post<T>(path: string, body?: unknown): Promise<T> {
  return (await apiRequest<T>(path, { method: "POST", body: body ?? {} })).data;
}

export const assignTicket = (id: number, technicianId: number, notes?: string) =>
  post<TicketDetail>(`/tickets/${id}/assign`, { technician_id: technicianId, notes });
export const unassignTicket = (id: number) =>
  post<TicketDetail>(`/tickets/${id}/unassign`);
export const resolveTicket = (id: number, resolutionSummary: string) =>
  post<TicketDetail>(`/tickets/${id}/resolve`, { resolution_summary: resolutionSummary });
export const closeTicket = (id: number, note?: string) =>
  post<TicketDetail>(`/tickets/${id}/close`, { note });
export const reopenTicket = (id: number, reason: string) =>
  post<TicketDetail>(`/tickets/${id}/reopen`, { reason });
export const cancelTicket = (id: number, reason: string) =>
  post<TicketDetail>(`/tickets/${id}/cancel`, { reason });
export const pauseTicketSla = (id: number, reason: string) =>
  post<TicketSlaDetail>(`/tickets/${id}/sla/pause`, { reason });
export const resumeTicketSla = (id: number) =>
  post<TicketSlaDetail>(`/tickets/${id}/sla/resume`);

export async function listComments(
  id: number,
  signal?: AbortSignal,
): Promise<TicketComment[]> {
  return (await apiRequest<TicketComment[]>(`/tickets/${id}/comments`, { signal })).data;
}

export const addComment = (
  id: number,
  input: { body: string; visibility?: "public" | "internal" },
) => post<TicketComment>(`/tickets/${id}/comments`, input);

export async function listHistory(
  id: number,
  signal?: AbortSignal,
): Promise<TicketHistoryEntry[]> {
  return (await apiRequest<TicketHistoryEntry[]>(`/tickets/${id}/history`, { signal })).data;
}

export async function listAttachments(
  id: number,
  signal?: AbortSignal,
): Promise<TicketAttachment[]> {
  return (await apiRequest<TicketAttachment[]>(`/tickets/${id}/attachments`, { signal })).data;
}

export async function uploadAttachment(
  id: number,
  file: File,
): Promise<TicketAttachment> {
  const form = new FormData();
  form.append("file", file);
  return (
    await apiRequest<TicketAttachment>(`/tickets/${id}/attachments`, {
      method: "POST",
      body: form,
    })
  ).data;
}

export async function deleteAttachment(
  id: number,
  attachmentId: number,
): Promise<void> {
  await apiRequest<null>(`/tickets/${id}/attachments/${attachmentId}`, {
    method: "DELETE",
  });
}

export const attachmentDownloadPath = (id: number, attachmentId: number) =>
  `/tickets/${id}/attachments/${attachmentId}/download`;
