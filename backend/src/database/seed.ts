import { and, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { hashPassword } from '../common/security/password.js';
import {
  ASSET_CATEGORIES,
  DEFAULT_SETTINGS,
  KNOWLEDGE_CATEGORIES,
  PERMISSIONS,
  ROLES,
  SLA_TARGETS,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
} from './seed-data.js';
import * as schema from './schema.js';

type Db = NodePgDatabase<typeof schema>;

/**
 * Idempotent master-data seed. Running it again never duplicates rows and
 * never removes permissions that an administrator added to a role.
 */
export async function seedMasterData(db: Db): Promise<void> {
  // Permissions
  const permissionRows = PERMISSIONS.map((perm) => ({
    name: perm.name,
    module: perm.name.split('.')[0],
    description: perm.description,
  }));
  await db
    .insert(schema.permissions)
    .values(permissionRows)
    .onConflictDoUpdate({
      target: schema.permissions.name,
      set: {
        module: sql`excluded.module`,
        description: sql`excluded.description`,
      },
    });
  const allPermissions = await db.select().from(schema.permissions);
  const permissionIdByName = new Map(allPermissions.map((x) => [x.name, x.id]));

  // Roles and their permissions
  for (const role of ROLES) {
    await db
      .insert(schema.roles)
      .values({
        name: role.name,
        displayName: role.displayName,
        description: role.description,
      })
      .onConflictDoNothing({ target: schema.roles.name });
    const [row] = await db
      .select()
      .from(schema.roles)
      .where(eq(schema.roles.name, role.name));

    const names =
      role.permissions === '*'
        ? allPermissions.map((x) => x.name)
        : role.permissions;
    const links = names.map((name) => {
      const permissionId = permissionIdByName.get(name);
      if (!permissionId) throw new Error(`Unknown permission in seed: ${name}`);
      return { roleId: row.id, permissionId };
    });
    if (links.length > 0) {
      await db
        .insert(schema.permissionRole)
        .values(links)
        .onConflictDoNothing();
    }
  }

  // Lookups
  await db
    .insert(schema.ticketPriorities)
    .values(TICKET_PRIORITIES)
    .onConflictDoNothing({ target: schema.ticketPriorities.code });
  await db
    .insert(schema.ticketStatuses)
    .values(TICKET_STATUSES)
    .onConflictDoNothing({ target: schema.ticketStatuses.code });
  await db
    .insert(schema.ticketCategories)
    .values(TICKET_CATEGORIES.map((name) => ({ name })))
    .onConflictDoNothing({ target: schema.ticketCategories.name });
  await db
    .insert(schema.assetCategories)
    .values(ASSET_CATEGORIES.map((name) => ({ name })))
    .onConflictDoNothing({ target: schema.assetCategories.name });
  await db
    .insert(schema.knowledgeCategories)
    .values(KNOWLEDGE_CATEGORIES.map((name) => ({ name })))
    .onConflictDoNothing({ target: schema.knowledgeCategories.name });
  await db
    .insert(schema.systemSettings)
    .values(DEFAULT_SETTINGS)
    .onConflictDoNothing({ target: schema.systemSettings.key });

  await seedDefaultSla(db);
}

async function seedDefaultSla(db: Db): Promise<void> {
  const existing = await db
    .select({ id: schema.slaPolicies.id })
    .from(schema.slaPolicies)
    .where(eq(schema.slaPolicies.isDefault, true));
  if (existing.length > 0) return;

  const [calendar] = await db
    .insert(schema.businessCalendars)
    .values({ name: 'Office Hours (Asia/Jakarta)', timezone: 'Asia/Jakarta' })
    .returning();
  await db.insert(schema.businessCalendarDays).values(
    [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) => {
      const working = dayOfWeek <= 5;
      return {
        businessCalendarId: calendar.id,
        dayOfWeek,
        isWorkingDay: working,
        startTime: working ? '08:00' : null,
        endTime: working ? '17:00' : null,
      };
    }),
  );

  const [policy] = await db
    .insert(schema.slaPolicies)
    .values({
      businessCalendarId: calendar.id,
      name: 'Default SLA',
      description: 'Targets are business minutes on the default calendar',
      isDefault: true,
    })
    .returning();
  const priorities = await db.select().from(schema.ticketPriorities);
  await db.insert(schema.slaPolicyPriorities).values(
    priorities.map((priority) => ({
      slaPolicyId: policy.id,
      priorityId: priority.id,
      responseTargetMinutes: SLA_TARGETS[priority.code][0],
      resolutionTargetMinutes: SLA_TARGETS[priority.code][1],
    })),
  );
}

/** Creates the first administrator if there is none (password from env). */
export async function seedAdmin(
  db: Db,
  email: string,
  password: string,
  name = 'System Administrator',
): Promise<boolean> {
  const [role] = await db
    .select()
    .from(schema.roles)
    .where(eq(schema.roles.name, 'super_admin'));
  const admins = await db
    .select({ id: schema.roleUser.id })
    .from(schema.roleUser)
    .where(eq(schema.roleUser.roleId, role.id));
  if (admins.length > 0) return false;

  const [user] = await db
    .insert(schema.users)
    .values({
      name,
      email: email.toLowerCase(),
      passwordHash: await hashPassword(password),
    })
    .onConflictDoNothing({ target: schema.users.email })
    .returning();
  if (!user) {
    throw new Error(
      `A user with e-mail ${email} already exists but is not an admin`,
    );
  }
  await db.insert(schema.roleUser).values({ userId: user.id, roleId: role.id });
  return true;
}

/** Optional sample data for local development only. */
export async function seedDemoData(db: Db, password: string): Promise<void> {
  const [it] = await db
    .insert(schema.departments)
    .values({ name: 'Information Technology', code: 'IT' })
    .onConflictDoNothing({ target: schema.departments.code })
    .returning();
  const [fin] = await db
    .insert(schema.departments)
    .values({ name: 'Finance', code: 'FIN' })
    .onConflictDoNothing({ target: schema.departments.code })
    .returning();
  const deptRows = await db
    .select()
    .from(schema.departments)
    .where(inArray(schema.departments.code, ['IT', 'FIN']));
  const dept = (code: string) =>
    (code === 'IT' ? it : fin) ?? deptRows.find((d) => d.code === code)!;

  const people = [
    {
      name: 'Dina Manager',
      email: 'manager@clouddesk.local',
      role: 'it_manager',
      dept: 'IT',
    },
    {
      name: 'Tono Technician',
      email: 'technician@clouddesk.local',
      role: 'technician',
      dept: 'IT',
    },
    {
      name: 'Eka Employee',
      email: 'employee@clouddesk.local',
      role: 'employee',
      dept: 'FIN',
    },
  ];
  const passwordHash = await hashPassword(password);
  for (const person of people) {
    const [user] = await db
      .insert(schema.users)
      .values({
        name: person.name,
        email: person.email,
        passwordHash,
        departmentId: dept(person.dept).id,
      })
      .onConflictDoNothing({ target: schema.users.email })
      .returning();
    if (!user) continue;
    const [role] = await db
      .select()
      .from(schema.roles)
      .where(and(eq(schema.roles.name, person.role)));
    await db
      .insert(schema.roleUser)
      .values({ userId: user.id, roleId: role.id });
  }
}
