"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useApiQuery } from "@/hooks/use-api-query";
import { getUnreadCount } from "@/services/notifications.service";

interface NotificationsContextValue {
  unread: number;
  /** Re-reads the unread counter (call after marking notifications read). */
  refreshUnread: () => void;
}

const NotificationsContext = createContext<NotificationsContextValue | null>(null);

const POLL_MS = 60_000;

/**
 * Keeps the unread counter in the topbar current: it is re-read every minute
 * and whenever a screen reports a change through `refreshUnread`.
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [tick, setTick] = useState(0);
  const query = useApiQuery(`unread-count:${tick}`, (signal) => getUnreadCount(signal));
  const { reload } = query;

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), POLL_MS);
    return () => window.clearInterval(timer);
  }, []);

  const refreshUnread = useCallback(() => reload(), [reload]);
  const value = useMemo(
    () => ({ unread: query.data ?? 0, refreshUnread }),
    [query.data, refreshUnread],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotificationsState(): NotificationsContextValue {
  const context = useContext(NotificationsContext);
  if (!context) throw new Error("useNotificationsState must be used inside <NotificationsProvider>.");
  return context;
}
