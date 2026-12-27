import { AlertCircle, CheckCircle2, Clock3 } from "lucide-react";
import { cx } from "@/lib/format";
import { notificationTone } from "@/lib/mappers";
import type { NotificationItem } from "@/types/domain";

export function NotificationIcon({ type, large = false }: { type: string; large?: boolean }) {
  const tone = notificationTone(type);
  const size = large ? 18 : 16;
  return (
    <span className={cx("notification-icon", large && "large", `tone-${tone}`)}>
      {tone === "red" ? <AlertCircle size={size} /> : tone === "amber" ? <Clock3 size={size} /> : <CheckCircle2 size={size} />}
    </span>
  );
}

/** Where a notification leads, based on the ids the backend attaches to it. */
export function notificationHref(item: NotificationItem): string | null {
  const data = item.data ?? {};
  const ticketId = Number(data.ticket_id);
  if (Number.isInteger(ticketId) && ticketId > 0) return `/tickets/${ticketId}`;
  const assetId = Number(data.asset_id);
  if (Number.isInteger(assetId) && assetId > 0) return "/assets";
  return null;
}
