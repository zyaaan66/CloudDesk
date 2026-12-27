// Types mirror the real CloudDesk API payloads (verified against the running
// backend; see docs/INTEGRATION_REPORT.md). Backend codes are the truth:
// status "in_progress", priority "high", SLA status "on_track".

export type TicketStatusCode =
  | "open"
  | "assigned"
  | "in_progress"
  | "pending"
  | "resolved"
  | "closed"
  | "cancelled";

export type PriorityCode = "critical" | "high" | "medium" | "low";

export type SlaStatusCode =
  | "on_track"
  | "at_risk"
  | "paused"
  | "breached"
  | "met"
  | "cancelled";

export type AssetStatusCode =
  | "available"
  | "assigned"
  | "maintenance"
  | "damaged"
  | "retired";

export type AssetCondition = "excellent" | "good" | "fair" | "poor";

export interface IdName {
  id: number;
  name: string;
}

// ---------------------------------------------------------------- auth

export interface DepartmentRef {
  id: number;
  name: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  department: DepartmentRef | null;
  roles: string[];
  permissions: string[];
  is_active: boolean;
  last_login_at: string | null;
}

export interface AuthSessionData {
  user: AuthUser;
  csrf_token: string;
}

// ------------------------------------------------------------- tickets

export interface TicketSlaSummary {
  status: SlaStatusCode;
  first_response_due_at: string | null;
  resolution_due_at: string | null;
  is_paused: boolean;
}

export interface TicketSlaDetail extends TicketSlaSummary {
  ticket_id: number;
  policy_id: number | null;
  first_response_breached_at: string | null;
  resolution_breached_at: string | null;
  paused_seconds: number;
  paused_business_minutes: number;
}

export interface TicketListItem {
  id: number;
  ticket_number: string;
  title: string;
  status: { id: number; code: TicketStatusCode; name: string };
  priority: { id: number; code: PriorityCode; name: string; level: number };
  category: IdName;
  department: IdName | null;
  requester: IdName;
  assignee: IdName | null;
  asset_id: number | null;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  sla: TicketSlaSummary | null;
  created_at: string;
  updated_at: string;
}

export interface TicketDetail extends Omit<TicketListItem, "requester" | "sla"> {
  requester: IdName & { email: string };
  sla: TicketSlaDetail | null;
  description: string;
  resolution_summary: string | null;
  cancelled_at: string | null;
  reopen_count: number;
  asset: {
    id: number;
    asset_code: string;
    brand: string | null;
    model: string | null;
  } | null;
  /** What the signed-in user may do; drives the action buttons. */
  allowed_actions: string[];
}

export interface TicketComment {
  id: number;
  ticket_id: number;
  body: string;
  visibility: "public" | "internal";
  author: IdName;
  created_at: string;
}

export interface TicketHistoryEntry {
  id: number;
  action: string;
  description: string;
  actor: IdName | null;
  old_value: unknown;
  new_value: unknown;
  created_at: string;
}

export interface TicketAttachment {
  id: number;
  ticket_id: number;
  original_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: { id: number; name: string | null };
  created_at: string;
}

export interface TicketListQuery {
  page?: number;
  per_page?: number;
  search?: string;
  status?: TicketStatusCode;
  priority_id?: number;
  category_id?: number;
  assignee_id?: number;
  requester_id?: number;
  unassigned?: boolean;
  overdue?: boolean;
  sort_by?: string;
  sort_direction?: "asc" | "desc";
}

export interface CreateTicketInput {
  title: string;
  description: string;
  category_id: number;
  priority_id: number;
  asset_id?: number | null;
  requester_id?: number;
  department_id?: number;
}

// -------------------------------------------------------------- lookups

export interface TicketCategory {
  id: number;
  name: string;
  description: string | null;
  is_active: boolean;
}

export interface TicketPriority {
  id: number;
  code: PriorityCode;
  name: string;
  level: number;
  is_active: boolean;
}

export interface TicketStatusLookup {
  id: number;
  code: TicketStatusCode;
  name: string;
  is_final: boolean;
}

export interface AssetCategory {
  id: number;
  name: string;
  description: string | null;
}

// --------------------------------------------------------------- assets

export interface Asset {
  id: number;
  asset_code: string;
  category: IdName;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_date: string | null;
  warranty_expiration: string | null;
  condition: AssetCondition;
  status: AssetStatusCode;
  location: string | null;
  description: string | null;
  assigned_to: { id: number; name: string; assigned_at: string } | null;
  created_at: string;
  updated_at: string;
}

export interface AssetAssignment {
  id: number;
  user: IdName;
  assigned_by: IdName | null;
  assigned_at: string;
  returned_at: string | null;
  notes: string | null;
}

export interface AssetMaintenance {
  id: number;
  maintenance_type: string;
  description: string;
  cost: string | null;
  started_at: string | null;
  completed_at: string | null;
  performed_by: IdName | null;
  condition_after: AssetCondition | null;
}

export interface AssetInput {
  asset_code: string;
  category_id: number;
  brand?: string;
  model?: string;
  serial_number?: string;
  purchase_date?: string;
  warranty_expiration?: string;
  condition?: AssetCondition;
  location?: string;
  description?: string;
}

// ---------------------------------------------------------------- users

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  department: DepartmentRef | null;
  roles: string[];
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Technician {
  id: number;
  name: string;
  email: string;
  department: DepartmentRef | null;
  open_tickets: number;
}

export interface Department {
  id: number;
  name: string;
  code: string;
  description: string | null;
  manager: { id: number; name: string | null } | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: number;
  name: string;
  display_name: string;
  description: string | null;
  permissions: string[];
}

export interface Permission {
  id: number;
  name: string;
  module: string;
  description: string | null;
}

// ------------------------------------------------------------------ SLA

export interface SlaPolicyPriority {
  priority_id: number;
  priority: { code: PriorityCode; name: string; level: number };
  response_target_minutes: number;
  resolution_target_minutes: number;
}

export interface SlaPolicy {
  id: number;
  business_calendar_id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  is_default: boolean;
  priorities: SlaPolicyPriority[];
}

export interface SlaTrackingRow extends TicketSlaDetail {
  ticket_number: string;
}

export interface BusinessCalendar {
  id: number;
  name: string;
  timezone: string;
  is_active: boolean;
}

// ------------------------------------------------------------ knowledge

export interface KnowledgeCategory {
  id: number;
  name: string;
  description: string | null;
}

export interface KnowledgeArticleSummary {
  id: number;
  title: string;
  slug: string;
  status: "draft" | "published" | "archived";
  category: IdName;
  author: IdName;
  excerpt: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeArticle
  extends Omit<KnowledgeArticleSummary, "excerpt"> {
  content: string;
}

// -------------------------------------------------------- notifications

export interface NotificationItem {
  id: number;
  type: string;
  title: string;
  message: string;
  data: Record<string, unknown> | null;
  read_at: string | null;
  created_at: string;
}

// ---------------------------------------------------------------- audit

export interface AuditLogEntry {
  id: number;
  actor: { id: number; name: string | null } | null;
  action: string;
  entity_type: string | null;
  entity_id: number | null;
  old_values: unknown;
  new_values: unknown;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

// ------------------------------------------------------------- settings

export interface SettingItem {
  key: string;
  value: number;
  description: string;
  min: number;
  max: number;
  updated_at: string;
}

// ------------------------------------------------------------ dashboard

export interface DashboardOverview {
  tickets: {
    total: number;
    open: number;
    in_progress: number;
    resolved: number;
    cancelled: number;
    overdue: number;
    sla_compliance_percent: number | null;
  };
  /** Counts keyed by asset status (only statuses that exist appear). */
  assets: Partial<Record<AssetStatusCode, number>>;
}

export interface LabelCount {
  label: string;
  count: number;
}

export interface TicketStatistics {
  by_status: LabelCount[];
  by_priority: LabelCount[];
  by_category: LabelCount[];
}

export interface TicketTrendPoint {
  date: string;
  created: number;
  resolved: number;
}

export interface SlaPerformanceRow {
  priority: string;
  tickets: number;
  response_breached: number;
  resolution_breached: number;
  response_compliance_percent: number | null;
  resolution_compliance_percent: number | null;
}

/** Raw SQL row: ids are strings and created_at is a Postgres timestamp. */
export interface RecentActivityRaw {
  id: string;
  action: string;
  description: string;
  created_at: string;
  ticket_id: string;
  ticket_number: string;
  actor_id: string | null;
  actor_name: string | null;
}

// -------------------------------------------------------------- reports

export interface TicketReportRow {
  ticket_number: string;
  title: string;
  status: string;
  priority: string;
  category: string;
  department: string | null;
  requester: string;
  assignee: string | null;
  created_at: string;
  first_response_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  resolution_hours: number | null;
  response_breached: boolean;
  resolution_breached: boolean;
}

export interface TechnicianReportRow {
  technician_id: string;
  technician: string;
  tickets_assigned: number;
  tickets_resolved: number;
  open_now: number;
  avg_resolution_hours: number | null;
  sla_compliance_percent: number | null;
}

export interface DepartmentReportRow {
  department_id: string;
  department: string;
  tickets: number;
  open_now: number;
  resolved: number;
  avg_resolution_hours: number | null;
}

export interface ReportEnvelope<Row> {
  summary: Record<string, unknown> | null;
  rows: Row[];
}
