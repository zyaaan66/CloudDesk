import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  Client,
  createApp,
  createUser,
  loginAs,
  TestApp,
  uniq,
  USERS,
} from './helpers.js';

describe('Assets', () => {
  let t: TestApp;
  let admin: Client, manager: Client, emp: Client;
  let categoryId: number;

  const newAsset = async (over: Record<string, unknown> = {}) => {
    const res = await manager.post('/assets', {
      asset_code: uniq('AST'),
      category_id: categoryId,
      brand: 'Dell',
      model: 'Latitude',
      ...over,
    });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data;
  };

  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, USERS.admin);
    manager = await loginAs(t, USERS.manager);
    emp = await loginAs(t, USERS.employee);
    categoryId = (await admin.get('/asset-categories')).body.data[0].id;
  });
  afterAll(() => t.close());

  it('creates assets and rejects duplicate codes and bad input', async () => {
    const a = await newAsset({ asset_code: 'LAP/001-' + uniq('x') });
    expect(a.status).toBe('available');
    const dup = await manager.post('/assets', {
      asset_code: a.asset_code,
      category_id: categoryId,
    });
    expect(dup.status).toBe(422);
    expect(dup.body.errors.asset_code).toBeDefined();
    expect(
      (
        await manager.post('/assets', {
          asset_code: 'bad code!',
          category_id: categoryId,
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await emp.post('/assets', {
          asset_code: uniq('E'),
          category_id: categoryId,
        })
      ).status,
    ).toBe(403);
  });

  it('assigns, blocks double assignment, returns and keeps history', async () => {
    const a = await newAsset();
    const ok = await manager.post(`/assets/${a.id}/assign`, {
      user_id: emp.userId,
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.status).toBe('assigned');
    expect(
      (
        await manager.post(`/assets/${a.id}/assign`, {
          user_id: manager.userId,
        })
      ).status,
    ).toBe(409);
    expect(
      (await manager.patch(`/assets/${a.id}/status`, { status: 'retired' }))
        .status,
    ).toBe(409);

    const ret = await manager.post(`/assets/${a.id}/return`, {
      condition: 'good',
    });
    expect(ret.status).toBe(200);
    expect(ret.body.data.status).toBe('available');
    expect(
      (await manager.post(`/assets/${a.id}/return`, { condition: 'good' }))
        .status,
    ).toBe(409);

    const hist = await manager.get(`/assets/${a.id}/assignments`);
    expect(hist.body.data.length).toBe(1);
    expect(hist.body.data[0].returned_at).toBeTruthy();
  });

  it('parallel assignment gives exactly one winner', async () => {
    const a = await newAsset();
    const u2 = await createUser(admin, 'employee');
    const res = await Promise.all([
      manager.post(`/assets/${a.id}/assign`, { user_id: emp.userId }),
      manager.post(`/assets/${a.id}/assign`, { user_id: u2.id }),
    ]);
    expect(res.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it('does not allow setting the assigned status manually and checks status values', async () => {
    const a = await newAsset();
    expect(
      (await manager.patch(`/assets/${a.id}/status`, { status: 'assigned' }))
        .status,
    ).toBe(422);
    expect(
      (await manager.patch(`/assets/${a.id}/status`, { status: 'maintenance' }))
        .status,
    ).toBe(200);
    expect(
      (await manager.post(`/assets/${a.id}/assign`, { user_id: emp.userId }))
        .status,
    ).toBe(409);
  });

  it('tracks maintenance records', async () => {
    const a = await newAsset();
    const m = await manager.post(`/assets/${a.id}/maintenance`, {
      maintenance_type: 'repair',
      description: 'Replace battery',
      cost: '150000.50',
    });
    expect(m.status).toBe(201);
    expect(
      (
        await manager.post(`/assets/${a.id}/maintenance`, {
          maintenance_type: 'repair',
          description: 'x',
          cost: 'abc',
        })
      ).status,
    ).toBe(422);
    const upd = await manager.put(
      `/assets/${a.id}/maintenance/${m.body.data.id}`,
      {
        maintenance_type: 'repair',
        description: 'Replace battery',
        completed_at: new Date().toISOString(),
      },
    );
    expect(upd.status).toBe(200);
    expect(
      (await manager.get(`/assets/${a.id}/maintenance`)).body.data.length,
    ).toBe(1);
  });

  it('limits employees to the assets they hold', async () => {
    const mine = await newAsset();
    const notMine = await newAsset();
    await manager.post(`/assets/${mine.id}/assign`, { user_id: emp.userId });
    const list = await emp.get('/assets?per_page=100');
    expect(list.status).toBe(200);
    const ids = list.body.data.map((x: any) => x.id);
    expect(ids).toContain(mine.id);
    expect(ids).not.toContain(notMine.id);
    expect((await emp.get(`/assets/${notMine.id}`)).status).toBe(404);
    expect((await emp.get(`/assets/${mine.id}`)).status).toBe(200);
  });

  it('refuses to delete a user that still holds an asset', async () => {
    const u = await createUser(admin, 'employee');
    const a = await newAsset();
    await manager.post(`/assets/${a.id}/assign`, { user_id: u.id });
    expect((await admin.delete(`/users/${u.id}`)).status).toBe(409);
  });
});
