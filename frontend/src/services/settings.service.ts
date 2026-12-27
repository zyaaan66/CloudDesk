import { apiRequest } from "@/lib/api-client";
import type { SettingItem } from "@/types/domain";

export async function listSettings(signal?: AbortSignal) {
  return (await apiRequest<SettingItem[]>("/settings", { signal })).data;
}
export async function updateSetting(key: string, value: number) {
  return (await apiRequest<SettingItem>(`/settings/${key}`, { method: "PUT", body: { value } })).data;
}
