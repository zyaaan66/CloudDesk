import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createApp,
  createUser,
  deptId,
  loginAs,
  PASSWORD,
  roleId,
  TestApp,
  USERS,
  uniq,
} from './helpers.js';

describe('RBAC and user management', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createApp();
  });
  afterAll(() => t.close());

  it('enforces permissions per endpoint', async () => {
    const employee = await loginAs(t, USERS.employee);
    const manager = await loginAs(t, USERS.manager);
    const admin = await loginAs(t, USERS.admin);

    expect((await employee.get('/users')).status).toBe(403);
    expect((await employee.get('/audit-logs')).status).toBe(403);
    expect((await employee.get('/reports/tickets')).status).toBe(403);
    expect((await employee.get('/settings')).status).toBe(403);
    expect((await employee.get('/roles')).status).toBe(403);

    expect((await manager.get('/users')).status).toBe(200);
    expect((await manager.get('/audit-logs')).status).toBe(403);
    expect((await manager.post('/users', {})).status).toBe(403);

    expect((await admin.get('/audit-logs')).status).toBe(200);
    expect((await admin.get('/settings')).status).toBe(200);
  });

  it('returns the standard validation envelope', async () => {
    const admin = await loginAs(t, USERS.admin);
    const res = await admin.post('/users', {
      name: '',
      email: 'not-an-email',
      password: 'x',
    });
    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(Object.keys(res.body.errors)).toEqual(
      expect.arrayContaining(['name', 'email', 'password']),
    );

    const unknownField = await admin.post('/users', {
      name: 'A',
      email: 'a@x.io',
      password: 'Valid-Pass-123',
      is_admin: true,
    });
    expect(unknownField.status).toBe(422);
  });

  it('gives new users the least-privileged role by default', async () => {
    const admin = await loginAs(t, USERS.admin);
    const email = `${uniq('plain')}@clouddesk.local`;
    const res = await admin.post('/users', {
      name: 'Plain',
      email: email.toUpperCase(),
      password: PASSWORD,
    });
    expect(res.status).toBe(201);
    expect(res.body.data.roles).toEqual(['employee']);
    expect(res.body.data.email).toBe(email); // normalised to lower case
    const dup = await admin.post('/users', {
      name: 'Plain',
      email,
      password: PASSWORD,
    });
    expect(dup.status).toBe(422);
    expect(dup.body.errors.email).toBeDefined();
  });

  it('protects roles: no self change, fixed super admin, assignable permissions', async () => {
    const admin = await loginAs(t, USERS.admin);
    const roles = (await admin.get('/roles')).body.data as Array<{
      id: number;
      name: string;
      permissions: string[];
    }>;
    const superAdmin = roles.find((r) => r.name === 'super_admin')!;
    const employeeRole = roles.find((r) => r.name === 'employee')!;

    expect(
      (
        await admin.put(`/users/${admin.userId}/roles`, {
          role_ids: [employeeRole.id],
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin.put(`/roles/${superAdmin.id}/permissions`, {
          permissions: [],
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await admin.put(`/roles/${employeeRole.id}/permissions`, {
          permissions: ['nope.nothing'],
        })
      ).status,
    ).toBe(422);

    // Adding then removing a permission takes effect immediately.
    const extended = [...employeeRole.permissions, 'knowledge.manage'];
    expect(
      (
        await admin.put(`/roles/${employeeRole.id}/permissions`, {
          permissions: extended,
        })
      ).status,
    ).toBe(200);
    const employee = await loginAs(t, USERS.employee);
    expect(
      (await employee.get('/auth/me')).body.data.user.permissions,
    ).toContain('knowledge.manage');
    expect(
      (
        await admin.put(`/roles/${employeeRole.id}/permissions`, {
          permissions: employeeRole.permissions,
        })
      ).status,
    ).toBe(200);
    expect(
      (await employee.get('/auth/me')).body.data.user.permissions,
    ).not.toContain('knowledge.manage');
  });

  it('manages roles, department, status and soft delete of a user', async () => {
    const admin = await loginAs(t, USERS.admin);
    const user = await createUser(admin, 'employee');
    const techRole = await roleId(admin, 'technician');

    const roles = await admin.put(`/users/${user.id}/roles`, {
      role_ids: [techRole],
    });
    expect(roles.status).toBe(200);
    expect(roles.body.data.roles).toEqual(['technician']);

    const itDept = await deptId(admin, 'IT');
    const dept = await admin.put(`/users/${user.id}/department`, {
      department_id: itDept,
    });
    expect(dept.body.data.department.id).toBe(itDept);

    const session = await loginAs(t, user.email);
    const off = await admin.patch(`/users/${user.id}/status`, {
      is_active: false,
    });
    expect(off.body.data.is_active).toBe(false);
    expect((await session.get('/auth/me')).status).toBe(401); // sessions revoked
    expect((await t.client().login(user.email)).status).toBe(403);

    expect((await admin.delete(`/users/${user.id}`)).status).toBe(204);
    expect((await admin.get(`/users/${user.id}`)).status).toBe(404);
    expect((await admin.delete(`/users/${admin.userId}`)).status).toBe(409);
  });

  it('only a super admin can grant the super admin role', async () => {
    const admin = await loginAs(t, USERS.admin);
    const manager = await createUser(admin, 'it_manager', 'IT');
    const target = await createUser(admin, 'employee');
    const superRole = await roleId(admin, 'super_admin');

    // give the manager the assign_roles permission through a custom grant
    const roles = (await admin.get('/roles')).body.data as Array<{
      id: number;
      name: string;
      permissions: string[];
    }>;
    const mgrRole = roles.find((r) => r.name === 'it_manager')!;
    await admin.put(`/roles/${mgrRole.id}/permissions`, {
      permissions: [...mgrRole.permissions, 'users.assign_roles'],
    });
    const mgr = await loginAs(t, manager.email);
    const res = await mgr.put(`/users/${target.id}/roles`, {
      role_ids: [superRole],
    });
    expect(res.status).toBe(403);
    await admin.put(`/roles/${mgrRole.id}/permissions`, {
      permissions: mgrRole.permissions,
    });
  });

  it('manages departments and refuses to delete ones in use', async () => {
    const admin = await loginAs(t, USERS.admin);
    const code = uniq('d')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 12);
    const created = await admin.post('/departments', {
      name: 'Temp Dept',
      code: code.toLowerCase(),
    });
    expect(created.status).toBe(201);
    expect(created.body.data.code).toBe(code);
    expect(
      (await admin.post('/departments', { name: 'Dup', code })).status,
    ).toBe(422);
    expect(
      (await admin.delete(`/departments/${created.body.data.id}`)).status,
    ).toBe(204);
    expect(
      (await admin.delete(`/departments/${await deptId(admin, 'FIN')}`)).status,
    ).toBe(409);
  });

  it('answers 404 for malformed or unknown ids', async () => {
    const admin = await loginAs(t, USERS.admin);
    expect((await admin.get('/users/abc')).status).toBe(404);
    expect((await admin.get('/users/99999999')).status).toBe(404);
    expect((await admin.get('/users/0')).status).toBe(404);
  });

  it('exposes a public health endpoint and a standard 404', async () => {
    const health = await t.client().raw().get('/api/v1/health');
    expect(health.status).toBe(200);
    const missing = await t.client().raw().get('/api/v1/nothing-here');
    expect(missing.status).toBe(404);
    expect(missing.body.success).toBe(false);
  });
});
