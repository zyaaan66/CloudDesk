import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type { AuditLogEntry } from "@/types/domain";
import { toPage, type Page } from "./page";

export interface AuditQuery {
  page?: number;
  per_page?: number;
  search?: string;
  actor_id?: number;
  action?: string;
  entity_type?: string;
  date_from?: string;
  date_to?: string;
}

export async function listAuditLogs(query: AuditQuery, signal?: AbortSignal): Promise<Page<AuditLogEntry>> {
  return toPage(await apiRequest<AuditLogEntry[]>(`/audit-logs${queryString({ ...query })}`, { signal }));
}
