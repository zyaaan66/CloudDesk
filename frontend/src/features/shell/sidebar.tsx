"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  HelpCircle,
  MoreHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Avatar } from "@/components/ui/avatar";
import { BrandLogo } from "@/components/ui/brand-logo";
import { cx } from "@/lib/format";
import { visibleNav } from "@/lib/navigation";
import { roleLabel } from "@/lib/mappers";
import { useCurrentUser, useAuth } from "@/features/auth/auth-context";

export function Sidebar({
  collapsed,
  mobileOpen,
  onMobileClose,
}: {
  collapsed: boolean;
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const user = useCurrentUser();
  const { can } = useAuth();
  const pathname = usePathname();
  const params = useSearchParams();
  const view = params.get("view") ?? params.get("section");
  const groups = visibleNav(can);
  const primaryRole = user.roles[0] ? roleLabel(user.roles[0]) : "No role";

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="mobile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onMobileClose}
          />
        )}
      </AnimatePresence>
      <motion.aside
        animate={{ width: collapsed ? 82 : 250 }}
        transition={{ duration: 0.25 }}
        className={cx("sidebar", mobileOpen && "mobile-open")}
        aria-label="Primary"
      >
        <div className="brand-row">
          <div className="brand-mark">
            <BrandLogo />
          </div>
          {!collapsed && (
            <div className="brand-name">
              Cloud<span>Desk</span>
            </div>
          )}
          <button className="sidebar-close mobile-only" onClick={onMobileClose} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="nav-scroll">
          {groups.map((group) => (
            <div className="nav-group" key={group.label}>
              <div className="nav-label">{!collapsed && group.label}</div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = item.match ? item.match(pathname, view) : pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onMobileClose}
                    title={collapsed ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={cx("nav-item", active && "active", collapsed && "collapsed")}
                  >
                    <Icon size={18} />
                    <span>{!collapsed && item.label}</span>
                    {active && !collapsed && <motion.span layoutId="nav-active" className="nav-active" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="help-box">
            {!collapsed && (
              <>
                <span className="help-icon">
                  <HelpCircle size={16} />
                </span>
                <div>
                  <strong>Need a hand?</strong>
                  <small>Browse the knowledge base</small>
                </div>
              </>
            )}
            <ChevronRight size={16} />
          </div>
          <div className="profile-mini">
            <Avatar name={user.name} seed={user.id} />
            {!collapsed && (
              <div>
                <strong>{user.name}</strong>
                <small>{primaryRole}</small>
              </div>
            )}
            <MoreHorizontal size={17} />
          </div>
        </div>
      </motion.aside>
    </>
  );
}
