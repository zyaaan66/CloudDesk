/**
 * CloudDesk database schema (PostgreSQL), schema v1.1.
 *
 * Kept in a single file on purpose: drizzle-kit loads this file directly and
 * does not resolve the `.js` import specifiers used elsewhere in the project.
 * See docs/architecture/DESIGN-DECISIONS.md for the reasoning behind the
 * differences from the v1.0 (MySQL) specification.
 */
import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/pg-core';

// ---------------------------------------------------------------- helpers
const pk = () =>
  bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();

const fk = (name: string) => bigint(name, { mode: 'number' });

const ts = (name: string) =>
  timestamp(name, { withTimezone: true, mode: 'date' });

const createdAt = () => ts('created_at').notNull().defaultNow();
const updatedAt = () =>
  ts('updated_at')
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

// ------------------------------------------------- A. identity & organization
export const departments = pgTable(
  'departments',
  {
    id: pk(),
    name: varchar('name', { length: 150 }).notNull(),
    code: varchar('code', { length: 30 }).notNull().unique(),
    description: text('description'),
    managerId: fk('manager_id').references((): AnyPgColumn => users.id, {
      onDelete: 'restrict',
    }),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('departments_manager_idx').on(t.managerId),
    index('departments_active_idx').on(t.isActive),
  ],
);

export const users = pgTable(
  'users',
  {
    id: pk(),
    name: varchar('name', { length: 150 }).notNull(),
    email: varchar('email', { length: 191 }).notNull().unique(),
    emailVerifiedAt: ts('email_verified_at'),
    passwordHash: varchar('password_hash', { length: 255 }).notNull(),
    departmentId: fk('department_id').references(() => departments.id, {
      onDelete: 'restrict',
    }),
    isActive: boolean('is_active').notNull().default(true),
    lastLoginAt: ts('last_login_at'),
    failedLoginCount: integer('failed_login_count').notNull().default(0),
    lockedUntil: ts('locked_until'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [
    index('users_department_idx').on(t.departmentId),
    index('users_active_idx').on(t.isActive),
  ],
);

export const roles = pgTable('roles', {
  id: pk(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  displayName: varchar('display_name', { length: 150 }).notNull(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const permissions = pgTable('permissions', {
  id: pk(),
  name: varchar('name', { length: 150 }).notNull().unique(),
  module: varchar('module', { length: 100 }).notNull(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const roleUser = pgTable(
  'role_user',
  {
    id: pk(),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    roleId: fk('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'restrict' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('role_user_unique').on(t.userId, t.roleId)],
);

export const permissionRole = pgTable(
  'permission_role',
  {
    id: pk(),
    roleId: fk('role_id')
      .notNull()
      .references(() => roles.id, { onDelete: 'cascade' }),
    permissionId: fk('permission_id')
      .notNull()
      .references(() => permissions.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('permission_role_unique').on(t.roleId, t.permissionId)],
);

export const sessions = pgTable(
  'sessions',
  {
    id: pk(),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    csrfToken: varchar('csrf_token', { length: 64 }).notNull(),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: varchar('user_agent', { length: 500 }),
    expiresAt: ts('expires_at').notNull(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    createdAt: createdAt(),
  },
  (t) => [
    index('sessions_user_idx').on(t.userId),
    index('sessions_expires_idx').on(t.expiresAt),
  ],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: pk(),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: varchar('token_hash', { length: 64 }).notNull().unique(),
    expiresAt: ts('expires_at').notNull(),
    usedAt: ts('used_at'),
    createdAt: createdAt(),
  },
  (t) => [index('password_resets_user_idx').on(t.userId)],
);

// ------------------------------------------------------ B. ticket management
export const ticketCategories = pgTable(
  'ticket_categories',
  {
    id: pk(),
    name: varchar('name', { length: 120 }).notNull().unique(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('ticket_categories_active_idx').on(t.isActive)],
);

export const ticketPriorities = pgTable('ticket_priorities', {
  id: pk(),
  code: varchar('code', { length: 30 }).notNull().unique(),
  name: varchar('name', { length: 50 }).notNull().unique(),
  level: smallint('level').notNull().unique(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const ticketStatuses = pgTable('ticket_statuses', {
  id: pk(),
  code: varchar('code', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  description: text('description'),
  isFinal: boolean('is_final').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: smallint('sort_order').notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Atomic per-year counter used to generate ticket numbers. */
export const ticketCounters = pgTable('ticket_counters', {
  year: integer('year').primaryKey(),
  lastNumber: integer('last_number').notNull().default(0),
});

export const assetCategories = pgTable('asset_categories', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const assets = pgTable(
  'assets',
  {
    id: pk(),
    assetCode: varchar('asset_code', { length: 50 }).notNull().unique(),
    categoryId: fk('category_id')
      .notNull()
      .references(() => assetCategories.id, { onDelete: 'restrict' }),
    brand: varchar('brand', { length: 100 }),
    model: varchar('model', { length: 150 }),
    serialNumber: varchar('serial_number', { length: 150 }).unique(),
    purchaseDate: date('purchase_date', { mode: 'string' }),
    warrantyExpiration: date('warranty_expiration', { mode: 'string' }),
    condition: varchar('condition', { length: 30 }).notNull().default('good'),
    status: varchar('status', { length: 30 }).notNull().default('available'),
    location: varchar('location', { length: 200 }),
    description: text('description'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [
    index('assets_category_status_idx').on(t.categoryId, t.status),
    index('assets_status_idx').on(t.status),
    check(
      'assets_condition_check',
      sql`${t.condition} in ('excellent','good','fair','poor')`,
    ),
    check(
      'assets_status_check',
      sql`${t.status} in ('available','assigned','maintenance','damaged','retired')`,
    ),
  ],
);

export const tickets = pgTable(
  'tickets',
  {
    id: pk(),
    ticketNumber: varchar('ticket_number', { length: 40 }).notNull().unique(),
    requesterId: fk('requester_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assigneeId: fk('assignee_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    departmentId: fk('department_id')
      .notNull()
      .references(() => departments.id, { onDelete: 'restrict' }),
    categoryId: fk('category_id')
      .notNull()
      .references(() => ticketCategories.id, { onDelete: 'restrict' }),
    priorityId: fk('priority_id')
      .notNull()
      .references(() => ticketPriorities.id, { onDelete: 'restrict' }),
    statusId: fk('status_id')
      .notNull()
      .references(() => ticketStatuses.id, { onDelete: 'restrict' }),
    assetId: fk('asset_id').references(() => assets.id, {
      onDelete: 'restrict',
    }),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull(),
    resolutionSummary: text('resolution_summary'),
    firstResponseAt: ts('first_response_at'),
    resolvedAt: ts('resolved_at'),
    closedAt: ts('closed_at'),
    cancelledAt: ts('cancelled_at'),
    reopenCount: integer('reopen_count').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [
    index('tickets_requester_idx').on(t.requesterId, t.createdAt),
    index('tickets_assignee_idx').on(t.assigneeId, t.statusId),
    index('tickets_department_idx').on(t.departmentId, t.createdAt),
    index('tickets_priority_idx').on(t.priorityId, t.statusId),
    index('tickets_category_idx').on(t.categoryId),
    index('tickets_status_idx').on(t.statusId, t.createdAt),
  ],
);

export const ticketComments = pgTable(
  'ticket_comments',
  {
    id: pk(),
    ticketId: fk('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    body: text('body').notNull(),
    visibility: varchar('visibility', { length: 20 })
      .notNull()
      .default('public'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ticket_comments_ticket_idx').on(t.ticketId, t.createdAt),
    check(
      'ticket_comments_visibility_check',
      sql`${t.visibility} in ('public','internal')`,
    ),
  ],
);

export const ticketAttachments = pgTable(
  'ticket_attachments',
  {
    id: pk(),
    ticketId: fk('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    commentId: fk('comment_id').references(() => ticketComments.id, {
      onDelete: 'set null',
    }),
    uploadedBy: fk('uploaded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    originalName: varchar('original_name', { length: 255 }).notNull(),
    storagePath: varchar('storage_path', { length: 500 }).notNull(),
    mimeType: varchar('mime_type', { length: 150 }).notNull(),
    fileSize: bigint('file_size', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('ticket_attachments_ticket_idx').on(t.ticketId),
    index('ticket_attachments_uploader_idx').on(t.uploadedBy),
  ],
);

/** Append-only (enforced by trigger in migration 0001). */
export const ticketHistories = pgTable(
  'ticket_histories',
  {
    id: pk(),
    ticketId: fk('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    actorId: fk('actor_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    action: varchar('action', { length: 100 }).notNull(),
    oldValue: jsonb('old_value'),
    newValue: jsonb('new_value'),
    description: text('description'),
    createdAt: createdAt(),
  },
  (t) => [index('ticket_histories_ticket_idx').on(t.ticketId, t.createdAt)],
);

export const ticketAssignments = pgTable(
  'ticket_assignments',
  {
    id: pk(),
    ticketId: fk('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    assignedTo: fk('assigned_to')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assignedBy: fk('assigned_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assignedAt: ts('assigned_at').notNull().defaultNow(),
    unassignedAt: ts('unassigned_at'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('ticket_assignments_ticket_idx').on(t.ticketId, t.assignedAt),
    index('ticket_assignments_user_idx').on(t.assignedTo, t.unassignedAt),
    uniqueIndex('ticket_assignments_one_active')
      .on(t.ticketId)
      .where(sql`${t.unassignedAt} is null`),
  ],
);

// --------------------------------------------------------- C. asset management
export const assetAssignments = pgTable(
  'asset_assignments',
  {
    id: pk(),
    assetId: fk('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assignedBy: fk('assigned_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    assignedAt: ts('assigned_at').notNull().defaultNow(),
    returnedAt: ts('returned_at'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('asset_assignments_asset_idx').on(t.assetId, t.returnedAt),
    index('asset_assignments_user_idx').on(t.userId, t.assignedAt),
    uniqueIndex('asset_assignments_one_active')
      .on(t.assetId)
      .where(sql`${t.returnedAt} is null`),
  ],
);

export const assetMaintenance = pgTable(
  'asset_maintenance',
  {
    id: pk(),
    assetId: fk('asset_id')
      .notNull()
      .references(() => assets.id, { onDelete: 'restrict' }),
    reportedBy: fk('reported_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    performedBy: fk('performed_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    maintenanceType: varchar('maintenance_type', { length: 50 }).notNull(),
    description: text('description').notNull(),
    cost: numeric('cost', { precision: 12, scale: 2 }),
    startedAt: ts('started_at').notNull(),
    completedAt: ts('completed_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('asset_maintenance_asset_idx').on(t.assetId, t.startedAt)],
);

// ------------------------------------------------ D. SLA & business calendar
export const businessCalendars = pgTable('business_calendars', {
  id: pk(),
  name: varchar('name', { length: 150 }).notNull(),
  timezone: varchar('timezone', { length: 100 }).notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const businessCalendarDays = pgTable(
  'business_calendar_days',
  {
    id: pk(),
    businessCalendarId: fk('business_calendar_id')
      .notNull()
      .references(() => businessCalendars.id, { onDelete: 'cascade' }),
    /** 1 = Monday ... 7 = Sunday */
    dayOfWeek: smallint('day_of_week').notNull(),
    startTime: time('start_time'),
    endTime: time('end_time'),
    isWorkingDay: boolean('is_working_day').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('business_calendar_days_unique').on(
      t.businessCalendarId,
      t.dayOfWeek,
    ),
    check(
      'business_calendar_days_dow_check',
      sql`${t.dayOfWeek} between 1 and 7`,
    ),
    check(
      'business_calendar_days_hours_check',
      sql`(not ${t.isWorkingDay}) or (${t.startTime} is not null and ${t.endTime} is not null and ${t.endTime} > ${t.startTime})`,
    ),
  ],
);

export const businessCalendarExceptions = pgTable(
  'business_calendar_exceptions',
  {
    id: pk(),
    businessCalendarId: fk('business_calendar_id')
      .notNull()
      .references(() => businessCalendars.id, { onDelete: 'cascade' }),
    exceptionDate: date('exception_date', { mode: 'string' }).notNull(),
    name: varchar('name', { length: 150 }).notNull(),
    isWorkingDay: boolean('is_working_day').notNull().default(false),
    startTime: time('start_time'),
    endTime: time('end_time'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('business_calendar_exceptions_unique').on(
      t.businessCalendarId,
      t.exceptionDate,
    ),
    check(
      'business_calendar_exceptions_hours_check',
      sql`(not ${t.isWorkingDay}) or (${t.startTime} is not null and ${t.endTime} is not null and ${t.endTime} > ${t.startTime})`,
    ),
  ],
);

export const slaPolicies = pgTable(
  'sla_policies',
  {
    id: pk(),
    businessCalendarId: fk('business_calendar_id')
      .notNull()
      .references(() => businessCalendars.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 150 }).notNull(),
    description: text('description'),
    isActive: boolean('is_active').notNull().default(true),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('sla_policies_one_default')
      .on(t.isDefault)
      .where(sql`${t.isDefault}`),
  ],
);

export const slaPolicyPriorities = pgTable(
  'sla_policy_priorities',
  {
    id: pk(),
    slaPolicyId: fk('sla_policy_id')
      .notNull()
      .references(() => slaPolicies.id, { onDelete: 'cascade' }),
    priorityId: fk('priority_id')
      .notNull()
      .references(() => ticketPriorities.id, { onDelete: 'restrict' }),
    responseTargetMinutes: integer('response_target_minutes').notNull(),
    resolutionTargetMinutes: integer('resolution_target_minutes').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('sla_policy_priorities_unique').on(t.slaPolicyId, t.priorityId),
    check(
      'sla_policy_priorities_targets_check',
      sql`${t.responseTargetMinutes} > 0 and ${t.resolutionTargetMinutes} >= ${t.responseTargetMinutes}`,
    ),
  ],
);

export const slaTracking = pgTable(
  'sla_tracking',
  {
    id: pk(),
    ticketId: fk('ticket_id')
      .notNull()
      .unique()
      .references(() => tickets.id, { onDelete: 'restrict' }),
    slaPolicyId: fk('sla_policy_id')
      .notNull()
      .references(() => slaPolicies.id, { onDelete: 'restrict' }),
    firstResponseDueAt: ts('first_response_due_at').notNull(),
    resolutionDueAt: ts('resolution_due_at').notNull(),
    firstResponseBreachedAt: ts('first_response_breached_at'),
    resolutionBreachedAt: ts('resolution_breached_at'),
    firstResponseWarnedAt: ts('first_response_warned_at'),
    resolutionWarnedAt: ts('resolution_warned_at'),
    /** Total business minutes the deadlines were extended by pauses. */
    pausedMinutes: integer('paused_minutes').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('sla_tracking_response_due_idx').on(t.firstResponseDueAt),
    index('sla_tracking_resolution_due_idx').on(t.resolutionDueAt),
  ],
);

export const slaPauses = pgTable(
  'sla_pauses',
  {
    id: pk(),
    slaTrackingId: fk('sla_tracking_id')
      .notNull()
      .references(() => slaTracking.id, { onDelete: 'restrict' }),
    startedAt: ts('started_at').notNull(),
    endedAt: ts('ended_at'),
    reason: varchar('reason', { length: 255 }).notNull(),
    createdBy: fk('created_by').references(() => users.id, {
      onDelete: 'restrict',
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('sla_pauses_tracking_idx').on(t.slaTrackingId, t.startedAt),
    uniqueIndex('sla_pauses_one_open')
      .on(t.slaTrackingId)
      .where(sql`${t.endedAt} is null`),
  ],
);

// ------------------------------------------------------------ E. knowledge base
export const knowledgeCategories = pgTable('knowledge_categories', {
  id: pk(),
  name: varchar('name', { length: 120 }).notNull().unique(),
  description: text('description'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const knowledgeArticles = pgTable(
  'knowledge_articles',
  {
    id: pk(),
    categoryId: fk('category_id')
      .notNull()
      .references(() => knowledgeCategories.id, { onDelete: 'restrict' }),
    authorId: fk('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 220 }).notNull().unique(),
    content: text('content').notNull(),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    publishedAt: ts('published_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('knowledge_articles_category_idx').on(t.categoryId, t.status),
    check(
      'knowledge_articles_status_check',
      sql`${t.status} in ('draft','published','archived')`,
    ),
  ],
);

// ------------------------------------------- F. notifications, audit, settings
export const notifications = pgTable(
  'notifications',
  {
    id: pk(),
    userId: fk('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 100 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    message: text('message').notNull(),
    data: jsonb('data'),
    readAt: ts('read_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.readAt, t.createdAt)],
);

/** Append-only (enforced by trigger in migration 0001). */
export const auditLogs = pgTable(
  'audit_logs',
  {
    id: pk(),
    actorId: fk('actor_id').references(() => users.id, {
      onDelete: 'restrict',
    }),
    action: varchar('action', { length: 120 }).notNull(),
    entityType: varchar('entity_type', { length: 120 }).notNull(),
    entityId: fk('entity_id'),
    oldValues: jsonb('old_values'),
    newValues: jsonb('new_values'),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: varchar('user_agent', { length: 500 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_logs_actor_idx').on(t.actorId, t.createdAt),
    index('audit_logs_entity_idx').on(t.entityType, t.entityId),
    index('audit_logs_action_idx').on(t.action, t.createdAt),
  ],
);

export const systemSettings = pgTable('system_settings', {
  id: pk(),
  key: varchar('key', { length: 150 }).notNull().unique(),
  value: jsonb('value'),
  description: text('description'),
  updatedBy: fk('updated_by').references(() => users.id, {
    onDelete: 'restrict',
  }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
