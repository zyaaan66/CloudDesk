import { apiRequest } from "@/lib/api-client";
import type {
  AssetCategory,
  TicketCategory,
  TicketPriority,
  TicketStatusLookup,
} from "@/types/domain";

export async function listTicketCategories(signal?: AbortSignal) {
  return (await apiRequest<TicketCategory[]>("/ticket-categories", { signal })).data;
}
export async function listTicketPriorities(signal?: AbortSignal) {
  return (await apiRequest<TicketPriority[]>("/ticket-priorities", { signal })).data;
}
export async function listTicketStatuses(signal?: AbortSignal) {
  return (await apiRequest<TicketStatusLookup[]>("/ticket-statuses", { signal })).data;
}
export async function listAssetCategories(signal?: AbortSignal) {
  return (await apiRequest<AssetCategory[]>("/asset-categories", { signal })).data;
}

type CategoryInput = { name: string; description?: string; is_active?: boolean };

export const createTicketCategory = async (input: CategoryInput) =>
  (await apiRequest<TicketCategory>("/ticket-categories", { method: "POST", body: input })).data;
export const updateTicketCategory = async (id: number, input: CategoryInput) =>
  (await apiRequest<TicketCategory>(`/ticket-categories/${id}`, { method: "PUT", body: input })).data;
export const deleteTicketCategory = async (id: number) => {
  await apiRequest<null>(`/ticket-categories/${id}`, { method: "DELETE" });
};
export const createAssetCategory = async (input: CategoryInput) =>
  (await apiRequest<AssetCategory>("/asset-categories", { method: "POST", body: input })).data;
export const updateAssetCategory = async (id: number, input: CategoryInput) =>
  (await apiRequest<AssetCategory>(`/asset-categories/${id}`, { method: "PUT", body: input })).data;
export const deleteAssetCategory = async (id: number) => {
  await apiRequest<null>(`/asset-categories/${id}`, { method: "DELETE" });
};
