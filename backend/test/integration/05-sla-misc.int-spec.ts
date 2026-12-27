import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SlaService } from '../../src/modules/sla/sla.service.js';
import {
  Client,
  createApp,
  Lookups,
  lookups,
  loginAs,
  newTicket,
  TestApp,
  uniq,
  USERS,
} from './helpers.js';

describe('SLA, knowledge, reports and settings', () => {
  let t: TestApp;
  let admin: Client, manager: Client, tech: Client, emp: Client;
  let L: Lookups;

  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, USERS.admin);
    manager = await loginAs(t, USERS.manager);
    tech = await loginAs(t, USERS.technician);
    emp = await loginAs(t, USERS.employee);
    L = await lookups(admin);
  });
  afterAll(() => t.close());

  it('has a default calendar and policy and a single default policy', async () => {
    const cal = await manager.get('/business-calendars');
    expect(cal.body.data.length).toBeGreaterThan(0);
    const pol = await manager.get('/sla/policies');
    expect(pol.body.data.filter((p: any) => p.is_default).length).toBe(1);
  });

  it('validates calendars', async () => {
    const bad = await admin.post('/business-calendars', {
      name: uniq('c'),
      timezone: 'Mars/Base',
      days: [],
    });
    expect(bad.status).toBe(422);
  });

  it('marks a breach once when a due date passes and never erases it', async () => {
    const tk = await newTicket(emp, L, { priority_id: L.priority.critical });
    await t.pool.query(
      `update sla_tracking set first_response_due_at = now() - interval '1 hour' where ticket_id = $1`,
      [tk.id],
    );
    const sla = t.app.get(SlaService);
    await sla.runChecks();
    const first = (await emp.get(`/tickets/${tk.id}`)).body.data.sla;
    expect(first.first_response_breached_at).toBeTruthy();
    expect(first.status).toBe('breached');
    await sla.runChecks();
    const second = (await emp.get(`/tickets/${tk.id}`)).body.data.sla;
    expect(second.first_response_breached_at).toBe(
      first.first_response_breached_at,
    );

    await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: tech.userId,
    });
    await tech.post(`/tickets/${tk.id}/comments`, { body: 'on it' });
    const after = (await emp.get(`/tickets/${tk.id}`)).body.data.sla;
    expect(after.first_response_breached_at).toBe(
      first.first_response_breached_at,
    );
  });

  it('pausing the SLA moves deadlines on resume', async () => {
    const tk = await newTicket(emp, L, { priority_id: L.priority.low });
    await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: tech.userId,
    });
    await tech.patch(`/tickets/${tk.id}/status`, { status: 'in_progress' });
    const before = (await tech.get(`/tickets/${tk.id}`)).body.data.sla
      .resolution_due_at;
    expect(
      (
        await tech.post(`/tickets/${tk.id}/sla/pause`, {
          reason: 'waiting for vendor',
        })
      ).status,
    ).toBe(200);
    expect(
      (await tech.post(`/tickets/${tk.id}/sla/pause`, { reason: 'again' }))
        .status,
    ).toBe(409);
    // pretend the pause started 3 days ago
    await t.pool.query(
      `update sla_pauses set started_at = now() - interval '3 days' where ended_at is null and sla_tracking_id = (select id from sla_tracking where ticket_id=$1)`,
      [tk.id],
    );
    expect((await tech.post(`/tickets/${tk.id}/sla/resume`, {})).status).toBe(
      200,
    );
    const after = (await tech.get(`/tickets/${tk.id}`)).body.data.sla
      .resolution_due_at;
    expect(new Date(after).getTime()).toBeGreaterThan(
      new Date(before).getTime(),
    );
    expect((await tech.post(`/tickets/${tk.id}/sla/resume`, {})).status).toBe(
      409,
    );
  });

  it('lists tracking for staff only', async () => {
    expect((await manager.get('/sla/tracking')).status).toBe(200);
    expect((await emp.get('/sla/tracking')).status).toBe(403);
  });

  it('shows drafts only to knowledge managers and publishes articles', async () => {
    const cat = await manager.post('/knowledge/categories', {
      name: uniq('Cat'),
    });
    expect(cat.status).toBe(201);
    const title = uniq('How to reset VPN');
    const art = await manager.post('/knowledge/articles', {
      title,
      content: 'Steps...',
      category_id: cat.body.data.id,
    });
    expect(art.status).toBe(201);
    expect(art.body.data.slug).toBeTruthy();
    const id = art.body.data.id;

    expect((await emp.get(`/knowledge/articles/${id}`)).status).toBe(404);
    expect(
      (await emp.get('/knowledge/articles?per_page=100')).body.data.map(
        (a: any) => a.id,
      ),
    ).not.toContain(id);

    expect(
      (await manager.patch(`/knowledge/articles/${id}/publish`)).status,
    ).toBe(200);
    expect((await emp.get(`/knowledge/articles/${id}`)).status).toBe(200);
    expect(
      (await emp.post('/knowledge/articles', { title: 'x', content: 'y' }))
        .status,
    ).toBe(403);

    expect(
      (await manager.patch(`/knowledge/articles/${id}/archive`)).status,
    ).toBe(200);
    expect((await emp.get(`/knowledge/articles/${id}`)).status).toBe(404);

    const same = await manager.post('/knowledge/articles', {
      title,
      content: 'again',
      category_id: cat.body.data.id,
    });
    expect(same.body.data.slug).not.toBe(art.body.data.slug);
  });

  it('serves scoped dashboards', async () => {
    for (const p of [
      'overview',
      'ticket-statistics',
      'ticket-trends',
      'asset-statistics',
      'sla-performance',
      'recent-activities',
    ]) {
      const m = await manager.get(`/dashboard/${p}`);
      expect(m.status, p).toBe(200);
    }
    const mine = await emp.get('/dashboard/overview');
    expect(mine.status).toBe(200);
  });

  it('produces reports and a safe CSV export', async () => {
    await newTicket(emp, L, { title: '=HYPERLINK("http://evil","x")' });
    for (const p of [
      'tickets',
      'sla',
      'assets',
      'technicians',
      'departments',
    ]) {
      expect((await manager.get(`/reports/${p}`)).status, p).toBe(200);
    }
    expect((await emp.get('/reports/tickets')).status).toBe(403);
    const csv = await manager.download('/reports/export?type=tickets');
    expect(csv.status).toBe(200);
    const text = (csv.body as Buffer).toString('utf8');
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text).not.toMatch(/(^|,)"?=HYPERLINK/m);
    expect(text).toMatch(/'=HYPERLINK/);
    expect((await manager.get('/reports/export?type=nonsense')).status).toBe(
      422,
    );
  });

  it('manages settings within their limits', async () => {
    const all = await admin.get('/settings');
    expect(all.status).toBe(200);
    const bad = await admin.put('/settings/sla.warning_threshold_percent', {
      value: 500,
    });
    expect(bad.status).toBe(422);
    const ok = await admin.put('/settings/sla.warning_threshold_percent', {
      value: 75,
    });
    expect(ok.status).toBe(200);
    await admin.put('/settings/sla.warning_threshold_percent', { value: 80 });
    expect(
      (await admin.put('/settings/unknown.key', { value: 1 })).status,
    ).toBe(404);
  });

  it('lets admins edit lookups, others read only', async () => {
    expect((await emp.get('/ticket-categories')).status).toBe(200);
    expect((await emp.post('/ticket-categories', { name: 'x' })).status).toBe(
      403,
    );
    const c = await admin.post('/ticket-categories', { name: uniq('Cat') });
    expect(c.status).toBe(201);
  });
});
