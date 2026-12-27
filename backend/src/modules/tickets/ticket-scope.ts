import { eq, or, SQL } from 'drizzle-orm';
import type { AuthUser } from '../../common/auth/auth.types.js';
import { can } from '../../common/auth/auth.types.js';
import { tickets } from '../../database/schema.js';

/** True when the user may see every ticket (staff scope). */
export const seesAllTickets = (user: AuthUser): boolean =>
  can(user, 'tickets.view_all');

/**
 * SQL condition restricting tickets to the user's scope:
 * everything for staff, otherwise tickets the user requested or is assigned.
 */
export function ticketScope(user: AuthUser): SQL | undefined {
  if (seesAllTickets(user)) return undefined;
  return or(eq(tickets.requesterId, user.id), eq(tickets.assigneeId, user.id));
}
