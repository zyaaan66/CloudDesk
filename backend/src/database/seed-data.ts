/** Master data used by the idempotent seed. Single source of truth for RBAC. */

export interface PermissionDef {
  name: string;
  description: string;
}

const p = (name: string, description: string): PermissionDef => ({
  name,
  description,
});

export const PERMISSIONS: PermissionDef[] = [
  p('dashboard.view', 'View the dashboard (scoped to the user)'),

  p('tickets.view', 'View own tickets (requester or assignee)'),
  p('tickets.view_all', 'View all tickets'),
  p('tickets.create', 'Create tickets'),
  p('tickets.update', 'Edit ticket details'),
  p('tickets.assign', 'Assign/unassign tickets and create on behalf of others'),
  p('tickets.assignable', 'Can be assigned tickets'),
  p('tickets.change_status', 'Change operational ticket status'),
  p('tickets.resolve', 'Resolve tickets'),
  p('tickets.close', 'Close tickets'),
  p('tickets.reopen', 'Reopen tickets'),
  p('tickets.cancel', 'Cancel tickets'),
  p('tickets.comment', 'Add public comments'),
  p('tickets.comment_internal', 'Add and read internal notes'),
  p('tickets.attachments', 'Upload and download ticket attachments'),

  p('sla.view', 'View SLA policies, calendars and tracking'),
  p('sla.manage', 'Manage SLA policies and business calendars'),
  p('sla.pause', 'Pause and resume ticket SLA'),

  p('assets.view', 'View all assets'),
  p('assets.view_own', 'View assets assigned to oneself'),
  p('assets.create', 'Register assets'),
  p('assets.update', 'Update assets and asset status'),
  p('assets.assign', 'Assign and return assets'),
  p('assets.maintenance', 'Manage asset maintenance records'),

  p('users.view', 'View users and the technician directory'),
  p('users.create', 'Create users'),
  p('users.update', 'Update users and activate/deactivate accounts'),
  p('users.delete', 'Soft delete users'),
  p('users.assign_roles', 'Assign roles to users'),
  p('roles.view', 'View roles and permissions'),
  p('roles.manage', 'Change the permissions of a role'),

  p('departments.view', 'View departments'),
  p('departments.manage', 'Create, edit and delete departments'),
  p('categories.manage', 'Manage ticket and asset categories'),

  p('knowledge.view', 'Read published knowledge base articles'),
  p('knowledge.manage', 'Manage articles (including drafts)'),

  p('reports.view', 'View reports'),
  p('reports.export', 'Export reports'),
  p('audit_logs.view', 'View audit logs'),
  p('settings.view', 'View system settings'),
  p('settings.manage', 'Change system settings'),
];

export interface RoleDef {
  name: string;
  displayName: string;
  description: string;
  /** '*' means every permission. */
  permissions: string[] | '*';
}

export const ROLES: RoleDef[] = [
  {
    name: 'super_admin',
    displayName: 'Super Admin',
    description: 'System administration and configuration',
    permissions: '*',
  },
  {
    name: 'it_manager',
    displayName: 'IT Manager',
    description: 'Oversight of IT operations',
    permissions: [
      'dashboard.view',
      'tickets.view',
      'tickets.view_all',
      'tickets.create',
      'tickets.update',
      'tickets.assign',
      'tickets.change_status',
      'tickets.close',
      'tickets.reopen',
      'tickets.cancel',
      'tickets.comment',
      'tickets.comment_internal',
      'tickets.attachments',
      'sla.view',
      'sla.pause',
      'assets.view',
      'assets.create',
      'assets.update',
      'assets.assign',
      'assets.maintenance',
      'users.view',
      'departments.view',
      'knowledge.view',
      'knowledge.manage',
      'reports.view',
      'reports.export',
    ],
  },
  {
    name: 'technician',
    displayName: 'Technician',
    description: 'Handles tickets and assets',
    permissions: [
      'dashboard.view',
      'tickets.view',
      'tickets.create',
      'tickets.assignable',
      'tickets.change_status',
      'tickets.resolve',
      'tickets.comment',
      'tickets.comment_internal',
      'tickets.attachments',
      'sla.view',
      'sla.pause',
      'assets.view',
      'assets.maintenance',
      'knowledge.view',
    ],
  },
  {
    name: 'employee',
    displayName: 'Employee',
    description: 'IT service user',
    permissions: [
      'dashboard.view',
      'tickets.view',
      'tickets.create',
      'tickets.close',
      'tickets.reopen',
      'tickets.cancel',
      'tickets.comment',
      'tickets.attachments',
      'assets.view_own',
      'knowledge.view',
    ],
  },
];

export const TICKET_PRIORITIES = [
  { code: 'critical', name: 'Critical', level: 1 },
  { code: 'high', name: 'High', level: 2 },
  { code: 'medium', name: 'Medium', level: 3 },
  { code: 'low', name: 'Low', level: 4 },
];

export const TICKET_STATUSES = [
  { code: 'open', name: 'Open', isFinal: false, sortOrder: 1 },
  { code: 'assigned', name: 'Assigned', isFinal: false, sortOrder: 2 },
  { code: 'in_progress', name: 'In Progress', isFinal: false, sortOrder: 3 },
  { code: 'pending', name: 'Pending', isFinal: false, sortOrder: 4 },
  { code: 'resolved', name: 'Resolved', isFinal: false, sortOrder: 5 },
  { code: 'closed', name: 'Closed', isFinal: true, sortOrder: 6 },
  { code: 'cancelled', name: 'Cancelled', isFinal: true, sortOrder: 7 },
];

export const TICKET_CATEGORIES = [
  'Hardware',
  'Software',
  'Network',
  'Account & Access',
  'Email',
  'Other',
];

export const ASSET_CATEGORIES = [
  'Laptop',
  'Desktop',
  'Monitor',
  'Printer',
  'Network Equipment',
  'Server',
  'Peripheral',
];

export const KNOWLEDGE_CATEGORIES = ['General', 'Troubleshooting', 'How-to'];

/** Response / resolution targets in business minutes. */
export const SLA_TARGETS: Record<string, [number, number]> = {
  critical: [15, 240],
  high: [30, 480],
  medium: [120, 1440],
  low: [240, 2880],
};

export const DEFAULT_SETTINGS = [
  {
    key: 'ticket.reopen_window_days',
    value: 7,
    description: 'Days after closing during which a ticket can be reopened',
  },
  {
    key: 'sla.warning_threshold_percent',
    value: 80,
    description: 'Percentage of the SLA window after which a warning is sent',
  },
];
