"use client";

import { Bell, Check, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, FetchingBar, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { cx, formatRelative } from "@/lib/format";
import { deleteNotification, listNotifications, markAllNotificationsRead, markNotificationRead } from "@/services/notifications.service";
import type { NotificationItem } from "@/types/domain";
import { useNotificationsState } from "./notifications-context";
import { NotificationIcon, notificationHref } from "./notification-view";

export function NotificationsView() {
  const router = useRouter();
  const { refreshUnread, unread } = useNotificationsState();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [page, setPage] = useState(1);
  const list = useApiQuery(`notifications:${onlyUnread}:${page}`, (s) => listNotifications({ page, per_page: 15, unread: onlyUnread || undefined }, s));
  const after = () => { refreshUnread(); list.reload(); };
  const markOne = useMutation(markNotificationRead, { onSuccess: after });
  const markAll = useMutation(markAllNotificationsRead, { successMessage: "All notifications marked as read", onSuccess: after });
  const remove = useMutation((id: number) => deleteNotification(id), { successMessage: "Notification deleted", onSuccess: after });

  const open = async (item: NotificationItem) => {
    if (!item.read_at) await markOne.run(item.id);
    const href = notificationHref(item);
    if (href) router.push(href);
  };

  return (
    <PageMotion>
      <PageHeader eyebrow="SYSTEM" title="Notifications" description="Stay informed about ticket activity, SLA changes, and team updates."
        action={<div className="header-actions"><Button variant={onlyUnread ? "primary" : "secondary"} onClick={() => { setOnlyUnread((v) => !v); setPage(1); }}>{onlyUnread ? "Showing unread" : "Unread only"}</Button><Button variant="secondary" icon={<Check size={16} />} disabled={unread === 0 || markAll.pending} onClick={() => void markAll.run()}>Mark all as read</Button></div>} />
      <SectionCard>
        <FetchingBar active={list.fetching && !!list.data} />
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <TableSkeleton rows={6} /> : list.data.rows.length === 0 ? (
          <EmptyState icon={Bell} title={onlyUnread ? "No unread notifications" : "No notifications yet"} description="Updates about your tickets and assets will show up here." />
        ) : (
          <>
            <div className="notification-center">
              {list.data.rows.map((item) => (
                <div key={item.id} className={cx("notification-center-item", item.read_at && "read")} role="button" tabIndex={0} onClick={() => void open(item)} onKeyDown={(e) => e.key === "Enter" && void open(item)}>
                  <NotificationIcon type={item.type} large />
                  <span><strong>{item.title}</strong><p>{item.message}</p><small>{formatRelative(item.created_at)}</small></span>
                  <span className="notification-action">
                    {item.read_at ? "Read" : "Unread"} {!item.read_at && <i />}
                    <button className="row-menu" aria-label="Delete notification" onClick={(e) => { e.stopPropagation(); void remove.run(item.id); }}><Trash2 size={15} /></button>
                  </span>
                </div>
              ))}
            </div>
            <Pagination meta={list.data.meta} noun="notifications" onPage={setPage} />
          </>
        )}
      </SectionCard>
    </PageMotion>
  );
}
