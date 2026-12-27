"use client";

import { AnimatePresence } from "framer-motion";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/features/auth/auth-context";
import { NotificationsProvider } from "@/features/notifications/notifications-context";
import { cx } from "@/lib/format";
import { NAV_GROUPS } from "@/lib/navigation";
import { CommandPalette } from "./command-palette";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

function useTitle(): string {
  const pathname = usePathname();
  const params = useSearchParams();
  const view = params.get("view") ?? params.get("section");
  const { can } = useAuth();
  return useMemo(() => {
    if (/^\/tickets\/\d+/.test(pathname)) return "Ticket Detail";
    if (pathname === "/tickets/new") return "Create Ticket";
    for (const group of NAV_GROUPS) {
      for (const item of group.items) {
        if (item.match?.(pathname, view)) {
          return item.href === "/tickets?view=assigned" && !can("tickets.view_all")
            ? "My Assigned Tickets"
            : item.label;
        }
      }
    }
    return "CloudDesk";
  }, [pathname, view, can]);
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const title = useTitle();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <NotificationsProvider>
      <div className="app-shell">
        <Sidebar
          collapsed={collapsed}
          mobileOpen={mobileOpen}
          onMobileClose={() => setMobileOpen(false)}
        />
        <div className={cx("main-shell", collapsed && "sidebar-collapsed")}>
          <Topbar
            title={title}
            onMenu={() => {
              if (window.innerWidth <= 850) {
                setMobileOpen(true);
              } else {
                setCollapsed((value) => !value);
              }
            }}
            onCommand={() => setCommandOpen(true)}
          />
          <main id="content">{children}</main>
        </div>
        <AnimatePresence>
          {commandOpen && <CommandPalette onClose={() => setCommandOpen(false)} />}
        </AnimatePresence>
      </div>
    </NotificationsProvider>
  );
}
