import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import {
  IS_PUBLIC_KEY,
  PERMISSIONS_KEY,
  RequestWithUser,
} from '../../common/auth/decorators.js';
import { setContextUser } from '../../common/request-context.js';
import { AuthService, SESSION_COOKIE } from './auth.service.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Global guard: every endpoint needs a valid session unless marked @Public().
 * Unsafe methods additionally need a matching Origin and X-CSRF-Token.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly allowedOrigin: string;

  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
    config: ConfigService,
  ) {
    this.allowedOrigin = new URL(
      config.getOrThrow<string>('FRONTEND_URL'),
    ).origin;
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const unsafe = !SAFE_METHODS.has(request.method);

    // Browsers always send Origin on cross-site unsafe requests.
    const origin = request.get('origin');
    if (unsafe && origin && origin !== this.allowedOrigin) {
      throw new ForbiddenException('Origin not allowed.');
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const cookies = request.cookies as Record<string, string> | undefined;
    const token = cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException('Unauthenticated.');

    const user = await this.auth.authenticate(token);
    if (!user) throw new UnauthorizedException('Unauthenticated.');

    if (unsafe) {
      const sent = request.get('x-csrf-token');
      if (!sent || !safeEqual(sent, user.csrfToken)) {
        throw new ForbiddenException('Invalid or missing CSRF token.');
      }
    }

    request.user = user;
    setContextUser(user.id);
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user || !required.every((p) => user.permissions.has(p))) {
      throw new ForbiddenException(
        'You do not have permission to perform this action.',
      );
    }
    return true;
  }
}
