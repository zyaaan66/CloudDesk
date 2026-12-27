import type {
  AssetCondition,
  AssetStatusCode,
  PriorityCode,
  SlaStatusCode,
  TicketStatusCode,
} from "@/types/domain";

// Backend codes are the truth; these maps only produce display labels and the
// badge styles from the Source A design.

export const STATUS_LABEL: Record<TicketStatusCode, string> = {
  open: "Open",
  assigned: "Assigned",
  in_progress: "In Progress",
  pending: "Pending",
  resolved: "Resolved",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const STATUS_STYLE: Record<TicketStatusCode, string> = {
  open: "bg-blue-50 text-blue-700",
  assigned: "bg-sky-50 text-sky-700",
  in_progress: "bg-amber-50 text-amber-700",
  pending: "bg-violet-50 text-violet-700",
  resolved: "bg-emerald-50 text-emerald-700",
  closed: "bg-slate-100 text-slate-600",
  cancelled: "bg-slate-100 text-slate-500",
};

export const PRIORITY_LABEL: Record<PriorityCode, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

export const PRIORITY_STYLE: Record<PriorityCode, string> = {
  critical: "bg-red-50 text-red-700",
  high: "bg-orange-50 text-orange-700",
  medium: "bg-amber-50 text-amber-700",
  low: "bg-emerald-50 text-emerald-700",
};

export const SLA_LABEL: Record<SlaStatusCode, string> = {
  on_track: "On Track",
  at_risk: "At Risk",
  paused: "Paused",
  breached: "Breached",
  met: "Met",
  cancelled: "Cancelled",
};

export const SLA_STYLE: Record<SlaStatusCode, string> = {
  on_track: "bg-emerald-50 text-emerald-700",
  at_risk: "bg-amber-50 text-amber-700",
  paused: "bg-slate-100 text-slate-600",
  breached: "bg-red-50 text-red-700",
  met: "bg-emerald-50 text-emerald-700",
  cancelled: "bg-slate-100 text-slate-500",
};

export const ASSET_STATUS_LABEL: Record<AssetStatusCode, string> = {
  available: "Available",
  assigned: "Assigned",
  maintenance: "In Maintenance",
  damaged: "Damaged",
  retired: "Retired",
};

export const ASSET_STATUS_STYLE: Record<AssetStatusCode, string> = {
  available: "bg-blue-50 text-blue-700",
  assigned: "bg-emerald-50 text-emerald-700",
  maintenance: "bg-amber-50 text-amber-700",
  damaged: "bg-red-50 text-red-700",
  retired: "bg-slate-100 text-slate-600",
};

export const CONDITION_LABEL: Record<AssetCondition, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  poor: "Poor",
};

export const CONDITION_STYLE: Record<AssetCondition, string> = {
  excellent: "bg-emerald-50 text-emerald-700",
  good: "bg-blue-50 text-blue-700",
  fair: "bg-amber-50 text-amber-700",
  poor: "bg-red-50 text-red-700",
};

export const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin",
  it_manager: "IT Manager",
  technician: "Technician",
  employee: "Employee",
};

export function roleLabel(name: string): string {
  return ROLE_LABEL[name] ?? name.replace(/_/g, " ");
}

/** Generic "snake_case" code → "Snake case" label for unknown backend codes. */
export function humanize(code: string): string {
  const text = code.replace(/[._]/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function statusLabel(code: string): string {
  return STATUS_LABEL[code as TicketStatusCode] ?? humanize(code);
}

export function priorityLabel(code: string): string {
  return PRIORITY_LABEL[code as PriorityCode] ?? humanize(code);
}

export type NotificationTone = "green" | "amber" | "red";

/** Tone for a notification icon, derived from its backend type. */
export function notificationTone(type: string): NotificationTone {
  if (type.includes("breach")) return "red";
  if (type.includes("warning")) return "amber";
  return "green";
}

/** Short action badge for audit entries ("ticket.created" → "Created"). */
export function auditActionLabel(action: string): string {
  const last = action.split(".").pop() ?? action;
  return humanize(last);
}
