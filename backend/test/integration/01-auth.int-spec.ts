import { Logger } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../src/modules/auth/auth.service.js';
import {
  createApp,
  createUser,
  loginAs,
  ORIGIN,
  PASSWORD,
  TestApp,
  USERS,
} from './helpers.js';

describe('Authentication', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(() => t.close());

  it('logs in, sets an HttpOnly cookie and never returns secrets', async () => {
    const c = t.client();
    const res = await c.login(USERS.employee);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    const cookie = (res.headers['set-cookie'] as unknown as string[]).join(';');
    expect(cookie).toMatch(/cd_session=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    expect(res.body.data.user.roles).toEqual(['employee']);
    expect(res.body.data.user.permissions).toContain('tickets.create');
    expect(res.body.data.csrf_token).toBeTruthy();
  });

  it('rejects wrong credentials with the same message for unknown e-mails', async () => {
    const a = await t.client().login(USERS.employee, 'wrong-password-1');
    const b = await t
      .client()
      .login('nobody@clouddesk.local', 'wrong-password-1');
    expect(a.status).toBe(401);
    expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });

  it('returns 401 without a session and the current user with one', async () => {
    const anon = await t.client().raw().get('/api/v1/auth/me');
    expect(anon.status).toBe(401);
    expect(anon.body).toEqual({
      success: false,
      message: 'Unauthenticated.',
      errors: null,
    });

    const c = await loginAs(t, USERS.manager);
    const me = await c.get('/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(USERS.manager);
  });

  it('enforces CSRF token and Origin on unsafe requests', async () => {
    const c = await loginAs(t, USERS.employee);
    const noToken = await c
      .raw()
      .post('/api/v1/tickets')
      .set('Origin', ORIGIN)
      .send({});
    expect(noToken.status).toBe(403);
    expect(noToken.body.message).toMatch(/CSRF/);

    const badToken = await c
      .raw()
      .post('/api/v1/tickets')
      .set('Origin', ORIGIN)
      .set('X-CSRF-Token', 'x'.repeat(c.csrf.length))
      .send({});
    expect(badToken.status).toBe(403);

    const evil = await c
      .raw()
      .post('/api/v1/tickets')
      .set('Origin', 'http://evil.example')
      .set('X-CSRF-Token', c.csrf)
      .send({});
    expect(evil.status).toBe(403);
    expect(evil.body.message).toMatch(/Origin/);

    const evilLogin = await t
      .client()
      .raw()
      .post('/api/v1/auth/login')
      .set('Origin', 'http://evil.example')
      .send({ email: USERS.employee, password: PASSWORD });
    expect(evilLogin.status).toBe(403);
  });

  it('logout ends the session', async () => {
    const c = await loginAs(t, USERS.employee);
    expect((await c.post('/auth/logout')).status).toBe(200);
    expect((await c.get('/auth/me')).status).toBe(401);
  });

  it('locks an account after repeated failures, even for the right password', async () => {
    const admin = await loginAs(t, USERS.admin);
    const user = await createUser(admin, 'employee');
    for (let i = 0; i < 5; i++) {
      expect(
        (await t.client().login(user.email, 'bad-password-1')).status,
      ).toBe(401);
    }
    const locked = await t.client().login(user.email, PASSWORD);
    expect(locked.status).toBe(429);
  });

  it('changes the password and signs out other sessions', async () => {
    const admin = await loginAs(t, USERS.admin);
    const user = await createUser(admin, 'employee');
    const first = await loginAs(t, user.email);
    const second = await loginAs(t, user.email);

    const bad = await first.put('/auth/password', {
      current_password: 'nope',
      password: 'New-Password-123',
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors.current_password).toBeDefined();

    const weak = await first.put('/auth/password', {
      current_password: PASSWORD,
      password: 'short',
    });
    expect(weak.status).toBe(422);

    const ok = await first.put('/auth/password', {
      current_password: PASSWORD,
      password: 'New-Password-123',
    });
    expect(ok.status).toBe(200);
    expect((await second.get('/auth/me')).status).toBe(401);
    expect((await first.get('/auth/me')).status).toBe(200);
    expect((await t.client().login(user.email, PASSWORD)).status).toBe(401);
    expect(
      (await t.client().login(user.email, 'New-Password-123')).status,
    ).toBe(200);
  });

  it('resets a forgotten password with a single-use token', async () => {
    const admin = await loginAs(t, USERS.admin);
    const user = await createUser(admin, 'employee');

    const warn = vi.spyOn(Logger.prototype, 'warn');
    const unknown = await t
      .client()
      .raw()
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ghost@clouddesk.local' });
    const known = await t
      .client()
      .raw()
      .post('/api/v1/auth/forgot-password')
      .send({ email: user.email });
    expect(unknown.status).toBe(200);
    expect(known.status).toBe(200);
    expect(unknown.body.message).toBe(known.body.message);

    const logged = warn.mock.calls
      .map((c) => String(c[0]))
      .find((m) => m.includes(user.email));
    warn.mockRestore();
    const token = logged!.split(': ').pop()!;

    const reset = await t
      .client()
      .raw()
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'Reset-Password-1' });
    expect(reset.status).toBe(200);
    const again = await t
      .client()
      .raw()
      .post('/api/v1/auth/reset-password')
      .send({ token, password: 'Reset-Password-2' });
    expect(again.status).toBe(422);
    expect(
      (await t.client().login(user.email, 'Reset-Password-1')).status,
    ).toBe(200);
  });

  it('can purge expired sessions', async () => {
    await expect(
      t.app.get(AuthService).purgeExpired(),
    ).resolves.toBeUndefined();
  });
});
