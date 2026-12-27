import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt, ne, sql } from 'drizzle-orm';
import type { AuthUser } from '../../common/auth/auth.types.js';
import {
  getDummyHash,
  hashPassword,
  verifyPassword,
} from '../../common/security/password.js';
import { fieldError } from '../../common/http/errors.js';
import { DRIZZLE_DB } from '../../database/database.module.js';
import type { DrizzleDB } from '../../database/database.module.js';
import {
  departments,
  passwordResets,
  sessions,
  users,
} from '../../database/schema.js';
import { AuditService } from '../audit/audit.service.js';
import { AccessService } from './access.service.js';

const MAX_FAILED_LOGINS = 5;
const LOCK_MINUTES = 15;
const RESET_TOKEN_HOURS = 1;
export const SESSION_COOKIE = 'cd_session';

const sha256 = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

export interface UserPayload {
  id: number;
  name: string;
  email: string;
  department: { id: number; name: string } | null;
  roles: string[];
  permissions: string[];
  is_active: boolean;
  last_login_at: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDB,
    private readonly config: ConfigService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  get sessionTtlMs(): number {
    return this.config.getOrThrow<number>('SESSION_TTL_HOURS') * 3_600_000;
  }

  async login(
    email: string,
    password: string,
    ip: string | null,
    userAgent: string | null,
  ): Promise<{ token: string; csrfToken: string; user: UserPayload }> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.email, email.trim().toLowerCase()),
          isNull(users.deletedAt),
        ),
      );

    if (!user) {
      // Spend the same time as a real check so timing does not leak accounts.
      await verifyPassword(password, await getDummyHash());
      await this.audit.log({
        action: 'auth.login_failed',
        entityType: 'user',
        actorId: null,
        newValues: { reason: 'unknown_email' },
      });
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.audit.log({
        action: 'auth.login_blocked',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
      });
      throw new HttpException(
        'Too many failed attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      const failed = user.failedLoginCount + 1;
      const lock = failed >= MAX_FAILED_LOGINS;
      await this.db
        .update(users)
        .set({
          failedLoginCount: lock ? 0 : failed,
          lockedUntil: lock
            ? new Date(Date.now() + LOCK_MINUTES * 60_000)
            : user.lockedUntil,
        })
        .where(eq(users.id, user.id));
      await this.audit.log({
        action: lock ? 'auth.account_locked' : 'auth.login_failed',
        entityType: 'user',
        entityId: user.id,
        actorId: user.id,
      });
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.isActive) {
      throw new ForbiddenException('This account has been deactivated.');
    }

    const token = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(24).toString('base64url');
    await this.db.insert(sessions).values({
      tokenHash: sha256(token),
      userId: user.id,
      csrfToken,
      ipAddress: ip ? ip.slice(0, 45) : null,
      userAgent,
      expiresAt: new Date(Date.now() + this.sessionTtlMs),
    });
    await this.db
      .update(users)
      .set({ lastLoginAt: new Date(), failedLoginCount: 0, lockedUntil: null })
      .where(eq(users.id, user.id));
    await this.audit.log({
      action: 'auth.login',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    return { token, csrfToken, user: await this.userPayload(user.id) };
  }

  async logout(user: AuthUser): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.id, user.sessionId));
    await this.audit.log({
      action: 'auth.logout',
      entityType: 'user',
      entityId: user.id,
    });
  }

  /** Resolves a cookie token into the authenticated user, or null. */
  async authenticate(token: string): Promise<AuthUser | null> {
    const [row] = await this.db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(
        and(
          eq(sessions.tokenHash, sha256(token)),
          gt(sessions.expiresAt, new Date()),
          isNull(users.deletedAt),
          eq(users.isActive, true),
        ),
      );
    if (!row) return null;

    const [roleNames, permissionNames] = await Promise.all([
      this.access.rolesOf(row.user.id),
      this.access.permissionsOf(row.user.id),
    ]);

    // Touch last_seen at most once a minute.
    if (Date.now() - row.session.lastSeenAt.getTime() > 60_000) {
      await this.db
        .update(sessions)
        .set({ lastSeenAt: new Date() })
        .where(eq(sessions.id, row.session.id));
    }

    return {
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      departmentId: row.user.departmentId,
      roles: roleNames,
      permissions: new Set(permissionNames),
      sessionId: row.session.id,
      csrfToken: row.session.csrfToken,
    };
  }

  async userPayload(userId: number): Promise<UserPayload> {
    const [row] = await this.db
      .select({ user: users, deptName: departments.name })
      .from(users)
      .leftJoin(departments, eq(departments.id, users.departmentId))
      .where(eq(users.id, userId));
    const [roleNames, permissionNames] = await Promise.all([
      this.access.rolesOf(userId),
      this.access.permissionsOf(userId),
    ]);
    return {
      id: row.user.id,
      name: row.user.name,
      email: row.user.email,
      department: row.user.departmentId
        ? { id: row.user.departmentId, name: row.deptName ?? '' }
        : null,
      roles: roleNames,
      permissions: permissionNames,
      is_active: row.user.isActive,
      last_login_at: row.user.lastLoginAt
        ? row.user.lastLoginAt.toISOString()
        : null,
    };
  }

  async changePassword(
    user: AuthUser,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const [row] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, user.id));
    if (!(await verifyPassword(currentPassword, row.passwordHash))) {
      throw fieldError(
        'current_password',
        'The current password is incorrect.',
      );
    }
    if (currentPassword === newPassword) {
      throw fieldError('password', 'The new password must be different.');
    }
    await this.db
      .update(users)
      .set({ passwordHash: await hashPassword(newPassword) })
      .where(eq(users.id, user.id));
    // Sign out every other device.
    await this.db
      .delete(sessions)
      .where(
        and(eq(sessions.userId, user.id), ne(sessions.id, user.sessionId)),
      );
    await this.audit.log({
      action: 'auth.password_changed',
      entityType: 'user',
      entityId: user.id,
    });
  }

  async revokeUserSessions(userId: number): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }

  async requestPasswordReset(email: string): Promise<void> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(
        and(
          eq(users.email, email.trim().toLowerCase()),
          isNull(users.deletedAt),
          eq(users.isActive, true),
        ),
      );
    if (!user) return; // the response is identical either way

    const token = randomBytes(32).toString('base64url');
    await this.db.insert(passwordResets).values({
      userId: user.id,
      tokenHash: sha256(token),
      expiresAt: new Date(Date.now() + RESET_TOKEN_HOURS * 3_600_000),
    });
    await this.audit.log({
      action: 'auth.password_reset_requested',
      entityType: 'user',
      entityId: user.id,
      actorId: user.id,
    });

    // No e-mail service in the zero-cost setup: outside production the link is
    // printed to the server log so the flow can be exercised locally.
    if (this.config.get('NODE_ENV') !== 'production') {
      this.logger.warn(`Password reset token for ${user.email}: ${token}`);
    } else {
      this.logger.warn(
        'Password reset requested but no mail transport is configured.',
      );
    }
  }

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const [reset] = await this.db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, sha256(token)),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date()),
        ),
      );
    if (!reset) {
      throw fieldError('token', 'The reset token is invalid or has expired.');
    }
    await this.db.transaction(async (tx) => {
      await tx
        .update(passwordResets)
        .set({ usedAt: new Date() })
        .where(eq(passwordResets.id, reset.id));
      await tx
        .update(users)
        .set({
          passwordHash: await hashPassword(newPassword),
          failedLoginCount: 0,
          lockedUntil: null,
        })
        .where(eq(users.id, reset.userId));
      await tx.delete(sessions).where(eq(sessions.userId, reset.userId));
      await this.audit.log(
        {
          action: 'auth.password_reset',
          entityType: 'user',
          entityId: reset.userId,
          actorId: reset.userId,
        },
        tx,
      );
    });
  }

  /** Housekeeping, called by the scheduler. */
  async purgeExpired(): Promise<void> {
    await this.db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
    await this.db
      .delete(passwordResets)
      .where(lt(passwordResets.expiresAt, sql`now() - interval '1 day'`));
  }
}
