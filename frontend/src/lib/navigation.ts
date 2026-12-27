import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Circle,
  FileClock,
  Gauge,
  Laptop,
  LayoutDashboard,
  Plus,
  Settings as SettingsIcon,
  ShieldCheck,
  Tag,
  Ticket,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";

export interface NavItem {
  label: string;
  icon: LucideIcon;
  href: string;
  /** Any one of these permissions shows the item (UX only). */
  anyOf: string[];
  /** Permissions that must all be absent (hides items a role does not use). */
  noneOf?: string[];
  /** Extra match rule for the active highlight. */
  match?: (pathname: string, view: string | null) => boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const startsWith = (prefix: string) => (pathname: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

// Same groups and order as the Source A sidebar. Visibility follows the real
// permissions from /auth/me instead of the demo role switcher.
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Workspace",
    items: [{ label: "Dashboard", icon: LayoutDashboard, href: "/dashboard", anyOf: ["dashboard.view"], match: startsWith("/dashboard") }],
  },
  {
    label: "Service Desk",
    items: [
      { label: "All Tickets", icon: Ticket, href: "/tickets", anyOf: ["tickets.view_all"], match: (p, v) => (p === "/tickets" && !v) || (p.startsWith("/tickets/") && p !== "/tickets/new") },
      { label: "Create Ticket", icon: Plus, href: "/tickets/new", anyOf: ["tickets.create"], match: (p) => p === "/tickets/new" },
      { label: "My Tickets", icon: UserCheck, href: "/tickets?view=my", anyOf: ["tickets.view"], match: (p, v) => p === "/tickets" && v === "my" },
      { label: "My Assigned Tickets", icon: BriefcaseBusiness, href: "/tickets?view=assigned", anyOf: ["tickets.assignable"], match: (p, v) => p === "/tickets" && v === "assigned" },
      { label: "Unassigned Tickets", icon: Circle, href: "/tickets?view=unassigned", anyOf: ["tickets.assign"], match: (p, v) => p === "/tickets" && v === "unassigned" },
    ],
  },
  {
    label: "IT Operations",
    items: [
      { label: "Asset Inventory", icon: Laptop, href: "/assets", anyOf: ["assets.view", "assets.view_own"], match: startsWith("/assets") },
      { label: "Technicians", icon: Users, href: "/technicians", anyOf: ["users.view"], match: (p, v) => p === "/technicians" && v !== "performance" },
      { label: "SLA Management", icon: Gauge, href: "/sla", anyOf: ["sla.view"], match: startsWith("/sla") },
    ],
  },
  {
    label: "Knowledge",
    items: [
      { label: "Knowledge Base", icon: BookOpen, href: "/knowledge", anyOf: ["knowledge.view"], match: startsWith("/knowledge") },
      { label: "Categories", icon: Tag, href: "/settings?section=categories", anyOf: ["categories.manage"], match: (p, v) => p === "/settings" && v === "categories" },
    ],
  },
  {
    label: "Analytics",
    items: [
      { label: "Reports", icon: BarChart3, href: "/reports", anyOf: ["reports.view"], match: startsWith("/reports") },
      { label: "Technician Performance", icon: TrendingUp, href: "/technicians?view=performance", anyOf: ["reports.view"], match: (p, v) => p === "/technicians" && v === "performance" },
    ],
  },
  {
    label: "Organization",
    items: [
      { label: "Users", icon: Users, href: "/users", anyOf: ["users.view"], match: startsWith("/users") },
      { label: "Departments", icon: Building2, href: "/departments", anyOf: ["departments.view"], match: startsWith("/departments") },
      { label: "Roles & Permissions", icon: ShieldCheck, href: "/roles", anyOf: ["roles.view"], match: startsWith("/roles") },
    ],
  },
  {
    label: "System",
    items: [
      { label: "Notifications", icon: Bell, href: "/notifications", anyOf: ["dashboard.view", "tickets.view"], match: startsWith("/notifications") },
      { label: "Audit Logs", icon: FileClock, href: "/audit", anyOf: ["audit_logs.view"], match: startsWith("/audit") },
      { label: "Settings", icon: SettingsIcon, href: "/settings", anyOf: ["settings.view"], match: (p, v) => p === "/settings" && v !== "categories" },
    ],
  },
];

export function visibleNav(can: (permission: string) => boolean): NavGroup[] {
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(
      (item) =>
        item.anyOf.some((permission) => can(permission)) &&
        !(item.noneOf ?? []).some((permission) => can(permission)),
    ),
  })).filter((group) => group.items.length > 0);
}
