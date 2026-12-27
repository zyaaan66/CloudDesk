import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type {
  Asset,
  AssetAssignment,
  AssetCondition,
  AssetInput,
  AssetMaintenance,
  AssetStatusCode,
} from "@/types/domain";
import { toPage, type Page } from "./page";

export interface AssetListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: AssetStatusCode;
  category_id?: number;
  condition?: AssetCondition;
  assigned_to?: number;
}

export async function listAssets(
  query: AssetListQuery,
  signal?: AbortSignal,
): Promise<Page<Asset>> {
  return toPage(await apiRequest<Asset[]>(`/assets${queryString({ ...query })}`, { signal }));
}

export async function getAsset(id: number, signal?: AbortSignal) {
  return (await apiRequest<Asset>(`/assets/${id}`, { signal })).data;
}
export async function createAsset(input: AssetInput) {
  return (await apiRequest<Asset>("/assets", { method: "POST", body: input })).data;
}
export async function updateAsset(id: number, input: AssetInput) {
  return (await apiRequest<Asset>(`/assets/${id}`, { method: "PUT", body: input })).data;
}
export async function setAssetStatus(
  id: number,
  input: { status: "available" | "maintenance" | "damaged" | "retired"; reason?: string },
) {
  return (await apiRequest<Asset>(`/assets/${id}/status`, { method: "PATCH", body: input })).data;
}
export async function assignAsset(id: number, input: { user_id: number; notes?: string }) {
  return (await apiRequest<Asset>(`/assets/${id}/assign`, { method: "POST", body: input })).data;
}
export async function returnAsset(
  id: number,
  input: { condition: AssetCondition; status?: "available" | "maintenance" | "damaged"; notes?: string },
) {
  return (await apiRequest<Asset>(`/assets/${id}/return`, { method: "POST", body: input })).data;
}
export async function listAssignments(id: number, signal?: AbortSignal) {
  return (await apiRequest<AssetAssignment[]>(`/assets/${id}/assignments`, { signal })).data;
}
export async function listMaintenance(id: number, signal?: AbortSignal) {
  return (await apiRequest<AssetMaintenance[]>(`/assets/${id}/maintenance`, { signal })).data;
}
export async function createMaintenance(
  id: number,
  input: { maintenance_type: string; description: string; cost?: string },
) {
  return (await apiRequest<AssetMaintenance>(`/assets/${id}/maintenance`, { method: "POST", body: input })).data;
}
