import { apiRequest } from "@/lib/api-client";
import { queryString } from "@/lib/query-string";
import type { NotificationItem } from "@/types/domain";
import { toPage, type Page } from "./page";

export async function listNotifications(
  query: { page?: number; per_page?: number; unread?: boolean },
  signal?: AbortSignal,
): Promise<Page<NotificationItem>> {
  return toPage(await apiRequest<NotificationItem[]>(`/notifications${queryString({ ...query })}`, { signal }));
}
export async function getUnreadCount(signal?: AbortSignal): Promise<number> {
  return (await apiRequest<{ count: number }>("/notifications/unread-count", { signal })).data.count;
}
export async function markNotificationRead(id: number) {
  return (await apiRequest<NotificationItem>(`/notifications/${id}/read`, { method: "PATCH", body: {} })).data;
}
export async function markAllNotificationsRead() {
  return (await apiRequest<{ updated: number }>("/notifications/read-all", { method: "PATCH", body: {} })).data;
}
export async function deleteNotification(id: number) {
  await apiRequest<null>(`/notifications/${id}`, { method: "DELETE" });
}
