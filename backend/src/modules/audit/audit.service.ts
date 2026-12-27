import { Inject, Injectable } from '@nestjs/common';
import { auditLogs } from '../../database/schema.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import type { Executor } from '../../common/db/executor.js';
import { getRequestContext } from '../../common/request-context.js';

export interface AuditEntry {
  action: string;
  entityType: string;
  entityId?: number | null;
  oldValues?: unknown;
  newValues?: unknown;
  /** Overrides the actor taken from the request (e.g. failed login). */
  actorId?: number | null;
}

const SENSITIVE_KEY = /pass(word)?|token|secret|hash|csrf|cookie|session/i;

/** Removes credentials from any payload before it is stored. */
export function sanitizeForAudit(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(sanitizeForAudit);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SENSITIVE_KEY.test(key) ? '[REDACTED]' : sanitizeForAudit(v);
    }
    return out;
  }
  return value;
}

@Injectable()
export class AuditService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDB) {}

  async log(entry: AuditEntry, executor?: Executor): Promise<void> {
    const ctx = getRequestContext();
    await (executor ?? this.db).insert(auditLogs).values({
      actorId:
        entry.actorId !== undefined ? entry.actorId : (ctx?.userId ?? null),
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      oldValues: sanitizeForAudit(entry.oldValues) ?? null,
      newValues: sanitizeForAudit(entry.newValues) ?? null,
      ipAddress: ctx?.ip ? ctx.ip.slice(0, 45) : null,
      userAgent: ctx?.userAgent ?? null,
    });
  }
}
