"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Bell, ChevronDown, ChevronRight, Command, LogOut, Menu, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar } from "@/components/ui/avatar";
import { useAuth, useCurrentUser } from "@/features/auth/auth-context";
import { ChangePasswordDialog } from "@/features/auth/change-password-dialog";
import { NotificationIcon, notificationHref } from "@/features/notifications/notification-view";
import { useNotificationsState } from "@/features/notifications/notifications-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { formatRelative } from "@/lib/format";
import { roleLabel } from "@/lib/mappers";
import {
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/services/notifications.service";
import { cx } from "@/lib/format";
import type { NotificationItem } from "@/types/domain";

function useDismiss<T extends HTMLElement>(open: boolean, onClose: () => void) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  return ref;
}

function NotificationBell() {
  const router = useRouter();
  const { unread, refreshUnread } = useNotificationsState();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss<HTMLDivElement>(open, close);

  const list = useApiQuery(
    "topbar-notifications",
    (signal) => listNotifications({ per_page: 6 }, signal),
    { enabled: open },
  );
  const { reload } = list;

  const markOne = useMutation(markNotificationRead, {
    onSuccess: () => {
      refreshUnread();
      reload();
    },
  });
  const markAll = useMutation(markAllNotificationsRead, {
    successMessage: "All notifications marked as read",
    onSuccess: () => {
      refreshUnread();
      reload();
    },
  });

  const items: NotificationItem[] = list.data?.rows ?? [];

  const openItem = async (item: NotificationItem) => {
    if (!item.read_at) await markOne.run(item.id);
    const href = notificationHref(item);
    if (href) {
      setOpen(false);
      router.push(href);
    }
  };

  return (
    <div className="notification-wrap" ref={ref}>
      <button
        className="icon-button"
        onClick={() => setOpen((value) => !value)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}
        aria-expanded={open}
      >
        <Bell size={19} />
        {unread > 0 && <span className="notification-dot">{unread > 99 ? "99+" : unread}</span>}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -5, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.98 }}
            className="notification-popover"
          >
            <div className="popover-heading">
              <div>
                <strong>Notifications</strong>
                <small>{unread} unread updates</small>
              </div>
              <button onClick={() => void markAll.run()} disabled={unread === 0 || markAll.pending}>
                Mark all read
              </button>
            </div>
            <div>
              {list.loading && <div className="skeleton-row"><div className="skeleton" style={{ flex: 1, height: 12 }} /></div>}
              {list.error && (
                <div className="skeleton-row" role="alert">
                  <small className="text-muted">Couldn’t load notifications.</small>
                  <button onClick={reload} style={{ marginLeft: "auto", border: 0, background: "transparent", color: "#2F7FD1", fontSize: 10 }}>Retry</button>
                </div>
              )}
              {!list.loading && !list.error && items.length === 0 && (
                <div className="skeleton-row"><small className="text-muted">You’re all caught up.</small></div>
              )}
              {items.map((item) => (
                <button key={item.id} onClick={() => void openItem(item)} className={cx("notification-item", item.read_at && "read")}>
                  <NotificationIcon type={item.type} />
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.message}</small>
                    <em>{formatRelative(item.created_at)}</em>
                  </span>
                  {!item.read_at && <i />}
                </button>
              ))}
            </div>
            <Link className="view-all" href="/notifications" onClick={close} style={{ textDecoration: "none" }}>
              View notification center <ChevronRight size={14} />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ProfileMenu() {
  const user = useCurrentUser();
  const { logout, can } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const ref = useDismiss<HTMLDivElement>(open, close);

  const signOut = async () => {
    setOpen(false);
    try {
      await logout();
      toast.success("You have been signed out");
    } catch {
      toast.error("Sign-out request failed, but this browser session was closed.");
    }
    router.replace("/login");
  };

  return (
    <div className="profile-wrap" ref={ref} style={{ position: "relative" }}>
      <button className="topbar-profile" onClick={() => setOpen((value) => !value)} aria-expanded={open} style={{ border: 0, background: "transparent" }}>
        <Avatar name={user.name} seed={user.id} />
        <div>
          <strong>{user.name}</strong>
          <small>{user.department?.name ?? user.email}</small>
        </div>
        <ChevronDown size={15} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -5, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -5, scale: 0.98 }}
            className="role-popover"
          >
            <div className="role-popover-heading">
              <strong>{user.name}</strong>
              <small>{user.email}</small>
            </div>
            <div className="role-option active" style={{ cursor: "default" }}>
              <span>
                <strong>{user.roles.map(roleLabel).join(", ") || "No role"}</strong>
                <small>{user.permissions.length} permissions</small>
              </span>
            </div>
            {can("settings.view") && (
              <Link className="role-option" href="/settings" onClick={close} style={{ textDecoration: "none" }}>
                <span>
                  <strong>Settings</strong>
                  <small>Workspace configuration</small>
                </span>
              </Link>
            )}
            <button className="role-option" onClick={() => { setOpen(false); setChangingPassword(true); }}>
              <span>
                <strong>Change password</strong>
                <small>Update your credentials</small>
              </span>
            </button>
            <button className="role-option" onClick={() => void signOut()}>
              <LogOut size={16} />
              <span>
                <strong>Sign out</strong>
                <small>End this session</small>
              </span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
      {changingPassword && <ChangePasswordDialog onClose={() => setChangingPassword(false)} />}
    </div>
  );
}

export function Topbar({
  title,
  onMenu,
  onCommand,
}: {
  title: string;
  onMenu: () => void;
  onCommand: () => void;
}) {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="sidebar-toggle" onClick={onMenu} aria-label="Toggle sidebar">
          <Menu size={19} />
        </button>
        <div className="topbar-title">
          <span className="breadcrumb">
            Workspace <ChevronRight size={13} />{" "}
          </span>
          <strong>{title}</strong>
        </div>
      </div>
      <div className="topbar-actions">
        <button className="command-trigger" onClick={onCommand}>
          <Search size={16} />
          <span>Search anything...</span>
          <kbd>
            <Command size={12} /> K
          </kbd>
        </button>
        <NotificationBell />
        <ProfileMenu />
      </div>
    </header>
  );
}
