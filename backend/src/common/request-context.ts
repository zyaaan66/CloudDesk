import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

export interface RequestContext {
  ip: string | null;
  userAgent: string | null;
  userId: number | null;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Makes IP, user agent and the acting user available to the audit trail. */
export function requestContextMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const ua = req.get('user-agent');
  storage.run(
    {
      ip: req.ip ?? null,
      userAgent: ua ? ua.slice(0, 500) : null,
      userId: null,
    },
    next,
  );
}

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function setContextUser(userId: number): void {
  const store = storage.getStore();
  if (store) store.userId = userId;
}
