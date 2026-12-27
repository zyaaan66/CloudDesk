import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type { BusinessCalendar, SlaPolicy, SlaTrackingRow } from "@/types/domain";
import { toPage, type Page } from "./page";

export async function listSlaPolicies(signal?: AbortSignal) {
  return (await apiRequest<SlaPolicy[]>("/sla/policies", { signal })).data;
}
export async function listBusinessCalendars(signal?: AbortSignal) {
  return (await apiRequest<BusinessCalendar[]>("/business-calendars", { signal })).data;
}
export async function listSlaTracking(
  query: { page?: number; per_page?: number; breached?: boolean },
  signal?: AbortSignal,
): Promise<Page<SlaTrackingRow>> {
  return toPage(await apiRequest<SlaTrackingRow[]>(`/sla/tracking${queryString({ ...query })}`, { signal }));
}
export async function updateSlaPolicy(
  id: number,
  input: {
    business_calendar_id: number;
    name: string;
    description?: string;
    is_active?: boolean;
    is_default?: boolean;
    priorities: Array<{
      priority_id: number;
      response_target_minutes: number;
      resolution_target_minutes: number;
    }>;
  },
) {
  return (await apiRequest<SlaPolicy>(`/sla/policies/${id}`, { method: "PUT", body: input })).data;
}
