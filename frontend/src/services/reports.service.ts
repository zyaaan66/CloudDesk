import { apiDownload, apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type {
  DashboardOverview,
  DepartmentReportRow,
  RecentActivityRaw,
  ReportEnvelope,
  SlaPerformanceRow,
  TechnicianReportRow,
  TicketReportRow,
  TicketStatistics,
  TicketTrendPoint,
  AssetStatusCode,
} from "@/types/domain";
import { toPage, type Page } from "./page";

// ------------------------------------------------------------ dashboard
export async function getDashboardOverview(signal?: AbortSignal) {
  return (await apiRequest<DashboardOverview>("/dashboard/overview", { signal })).data;
}
export async function getTicketStatistics(signal?: AbortSignal) {
  return (await apiRequest<TicketStatistics>("/dashboard/ticket-statistics", { signal })).data;
}
export async function getTicketTrends(days: number, signal?: AbortSignal) {
  return (await apiRequest<TicketTrendPoint[]>(`/dashboard/ticket-trends${queryString({ days })}`, { signal })).data;
}
export async function getSlaPerformance(signal?: AbortSignal) {
  return (await apiRequest<SlaPerformanceRow[]>("/dashboard/sla-performance", { signal })).data;
}
export async function getRecentActivities(limit: number, signal?: AbortSignal) {
  return (await apiRequest<RecentActivityRaw[]>(`/dashboard/recent-activities${queryString({ limit })}`, { signal })).data;
}
export async function getAssetStatistics(signal?: AbortSignal) {
  return (
    await apiRequest<{
      by_status: Array<{ label: AssetStatusCode; count: number }>;
      by_condition: Array<{ label: string; count: number }>;
      by_category: Array<{ label: string; count: number }>;
      warranty_expiring_30_days: number;
    }>("/dashboard/asset-statistics", { signal })
  ).data;
}

// -------------------------------------------------------------- reports
export interface ReportFilters {
  date_from?: string;
  date_to?: string;
  department_id?: number;
  technician_id?: number;
}

export async function getTicketReport(
  query: ReportFilters & { page?: number; per_page?: number },
  signal?: AbortSignal,
): Promise<Page<TicketReportRow>> {
  return toPage(await apiRequest<TicketReportRow[]>(`/reports/tickets${queryString({ ...query })}`, { signal }));
}
export async function getTechnicianReport(filters: ReportFilters, signal?: AbortSignal) {
  return (await apiRequest<ReportEnvelope<TechnicianReportRow>>(`/reports/technicians${queryString({ ...filters })}`, { signal })).data;
}
export async function getDepartmentReport(filters: ReportFilters, signal?: AbortSignal) {
  return (await apiRequest<ReportEnvelope<DepartmentReportRow>>(`/reports/departments${queryString({ ...filters })}`, { signal })).data;
}
export async function getSlaReport(filters: ReportFilters, signal?: AbortSignal) {
  return (await apiRequest<ReportEnvelope<SlaPerformanceRow>>(`/reports/sla${queryString({ ...filters })}`, { signal })).data;
}

export type ExportType = "tickets" | "sla" | "assets" | "technicians" | "departments";

export function exportReport(type: ExportType, filters: ReportFilters) {
  return apiDownload(`/reports/export${queryString({ type, format: "csv", ...filters })}`);
}
