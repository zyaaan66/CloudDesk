import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createApp,
  createUser,
  Lookups,
  lookups,
  loginAs,
  newTicket,
  PNG,
  TestApp,
  USERS,
  Client,
} from './helpers.js';

describe('Ticket lifecycle', () => {
  let t: TestApp;
  let admin: Client, manager: Client, tech: Client, emp: Client, other: Client;
  let L: Lookups;

  beforeAll(async () => {
    t = await createApp();
    admin = await loginAs(t, USERS.admin);
    manager = await loginAs(t, USERS.manager);
    tech = await loginAs(t, USERS.technician);
    emp = await loginAs(t, USERS.employee);
    const o = await createUser(admin, 'employee', 'FIN');
    other = await loginAs(t, o.email);
    L = await lookups(admin);
  });
  afterAll(() => t.close());

  it('creates a ticket with a unique number, SLA and open status', async () => {
    const a = await newTicket(emp, L);
    const b = await newTicket(emp, L);
    expect(a.ticket_number).toMatch(/^CD-\d{4}-\d{6}$/);
    expect(a.ticket_number).not.toBe(b.ticket_number);
    expect(a.status.code).toBe('open');
    const detail = (await emp.get(`/tickets/${a.id}`)).body.data;
    expect(detail.sla.first_response_due_at).toBeTruthy();
    expect(detail.sla.resolution_due_at).toBeTruthy();
    expect(Array.isArray(detail.allowed_actions)).toBe(true);
  });

  it('validates input and refuses staff-only fields from employees', async () => {
    const bad = await emp.post('/tickets', {
      title: '',
      description: '',
      category_id: 0,
    });
    expect(bad.status).toBe(422);
    const onBehalf = await emp.post('/tickets', {
      title: 'x',
      description: 'y',
      category_id: L.categoryId,
      priority_id: L.priority.low,
      requester_id: 1,
    });
    expect([403, 422]).toContain(onBehalf.status);
  });

  it('scopes visibility: own tickets only for employees, 404 for others', async () => {
    const mine = await newTicket(emp, L);
    expect((await other.get(`/tickets/${mine.id}`)).status).toBe(404);
    expect(
      (await other.put(`/tickets/${mine.id}`, { title: 'hack' })).status,
    ).toBe(404);
    const list = await other.get('/tickets?per_page=100');
    expect(list.body.data.map((x: any) => x.id)).not.toContain(mine.id);
    const staff = await manager.get(`/tickets/${mine.id}`);
    expect(staff.status).toBe(200);
    expect(list.body.meta).toBeDefined();
  });

  it('assigns only to assignable users and walks the happy path with history', async () => {
    const tk = await newTicket(emp, L, { priority_id: L.priority.high });
    const techId = tech.userId;
    const nonTech = await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: emp.userId,
    });
    expect(nonTech.status).toBe(422);
    expect(
      (await emp.post(`/tickets/${tk.id}/assign`, { technician_id: techId }))
        .status,
    ).toBe(403);

    const assigned = await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: techId,
    });
    expect(assigned.status).toBe(200);
    expect(assigned.body.data.status.code).toBe('assigned');

    // invalid manual transitions
    expect(
      (
        await tech.patch(`/tickets/${tk.id}/status`, {
          status: 'pending',
          reason: 'x',
        })
      ).status,
    ).toBe(409);

    expect(
      (await tech.patch(`/tickets/${tk.id}/status`, { status: 'in_progress' }))
        .body.data.status.code,
    ).toBe('in_progress');

    // pending needs a reason
    const noReason = await tech.patch(`/tickets/${tk.id}/status`, {
      status: 'pending',
    });
    expect(noReason.status).toBe(422);
    const pend = await tech.patch(`/tickets/${tk.id}/status`, {
      status: 'pending',
      reason: 'waiting for user',
      pause_sla: true,
    });
    expect(pend.body.data.status.code).toBe('pending');
    expect(
      (await tech.get(`/tickets/${tk.id}/sla/pauses`)).body.data.length,
    ).toBe(1);

    expect(
      (await tech.patch(`/tickets/${tk.id}/status`, { status: 'in_progress' }))
        .status,
    ).toBe(200);

    // resolve needs a summary
    expect((await tech.post(`/tickets/${tk.id}/resolve`, {})).status).toBe(422);
    const resolved = await tech.post(`/tickets/${tk.id}/resolve`, {
      resolution_summary: 'Reset the password',
    });
    expect(resolved.body.data.status.code).toBe('resolved');
    expect(
      (
        await tech.post(`/tickets/${tk.id}/resolve`, {
          resolution_summary: 'again',
        })
      ).status,
    ).toBe(409);

    // requester closes, ticket is then frozen for comments? closing works
    const closed = await emp.post(`/tickets/${tk.id}/close`, {});
    expect(closed.status).toBe(200);
    expect(closed.body.data.status.code).toBe('closed');

    const reopened = await emp.post(`/tickets/${tk.id}/reopen`, {
      reason: 'Still broken',
    });
    expect(reopened.status).toBe(200);
    expect(['open', 'assigned', 'in_progress']).toContain(
      reopened.body.data.status.code,
    );

    const history = await manager.get(`/tickets/${tk.id}/history`);
    expect(history.body.data.length).toBeGreaterThanOrEqual(6);

    const audit = await admin.get('/audit-logs?per_page=100');
    expect(audit.status).toBe(200);
    expect(audit.body.data.length).toBeGreaterThan(0);
  });

  it('unassign returns the ticket to open and cancel is terminal', async () => {
    const tk = await newTicket(emp, L);
    await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: tech.userId,
    });
    const un = await manager.post(`/tickets/${tk.id}/unassign`, {});
    expect(un.body.data.status.code).toBe('open');
    expect(
      (
        await emp.post(`/tickets/${tk.id}/cancel`, {
          reason: 'no longer needed',
        })
      ).body.data.status.code,
    ).toBe('cancelled');
    expect(
      (
        await manager.post(`/tickets/${tk.id}/assign`, {
          technician_id: tech.userId,
        })
      ).status,
    ).toBe(409);
    expect(
      (await emp.post(`/tickets/${tk.id}/cancel`, { reason: 'again' })).status,
    ).toBe(409);
  });

  it('parallel assignment leaves exactly one active assignee', async () => {
    const tk = await newTicket(emp, L);
    const t2 = await createUser(admin, 'technician', 'IT');
    const res = await Promise.all([
      manager.post(`/tickets/${tk.id}/assign`, { technician_id: tech.userId }),
      manager.post(`/tickets/${tk.id}/assign`, { technician_id: t2.id }),
    ]);
    expect(res.every((r) => [200, 409].includes(r.status))).toBe(true);
    const { rows } = await t.pool.query(
      'select count(*)::int c from ticket_assignments where ticket_id=$1 and unassigned_at is null',
      [tk.id],
    );
    expect(rows[0].c).toBe(1);
  });

  it('records first response and hides internal comments from requesters', async () => {
    const tk = await newTicket(emp, L);
    await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: tech.userId,
    });

    // a requester comment is not a first response
    await emp.post(`/tickets/${tk.id}/comments`, { body: 'Any update?' });
    let detail = (await emp.get(`/tickets/${tk.id}`)).body.data;
    expect(detail.first_response_at ?? null).toBeNull();

    // internal comment from staff is not a first response either
    expect(
      (
        await tech.post(`/tickets/${tk.id}/comments`, {
          body: 'note to self',
          visibility: 'internal',
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await emp.post(`/tickets/${tk.id}/comments`, {
          body: 'sneaky',
          visibility: 'internal',
        })
      ).status,
    ).toBeGreaterThanOrEqual(400);

    const visible = await emp.get(`/tickets/${tk.id}/comments`);
    expect(visible.body.data.map((c: any) => c.body)).not.toContain(
      'note to self',
    );
    const staffView = await tech.get(`/tickets/${tk.id}/comments`);
    expect(staffView.body.data.map((c: any) => c.body)).toContain(
      'note to self',
    );

    await tech.post(`/tickets/${tk.id}/comments`, { body: 'Looking into it' });
    detail = (await emp.get(`/tickets/${tk.id}`)).body.data;
    expect(detail.first_response_at).toBeTruthy();
  });

  it('notifies the people involved', async () => {
    const tk = await newTicket(emp, L);
    await manager.post(`/tickets/${tk.id}/assign`, {
      technician_id: tech.userId,
    });
    const n = await tech.get('/notifications?per_page=50');
    expect(n.status).toBe(200);
    expect(n.body.data.length).toBeGreaterThan(0);
    const count = await tech.get('/notifications/unread-count');
    expect(count.body.data.count ?? count.body.data.unread).toBeGreaterThan(0);
    const first = n.body.data[0];
    expect((await emp.patch(`/notifications/${first.id}/read`)).status).toBe(
      404,
    ); // not theirs
    expect((await tech.patch(`/notifications/${first.id}/read`)).status).toBe(
      200,
    );
    expect((await tech.patch('/notifications/read-all')).status).toBe(200);
  });

  it('handles attachments safely', async () => {
    const tk = await newTicket(emp, L);
    const up = await emp.upload(
      `/tickets/${tk.id}/attachments`,
      'screen.png',
      PNG,
    );
    expect(up.status).toBe(201);
    const id = up.body.data.id;
    const dl = await emp.download(
      `/tickets/${tk.id}/attachments/${id}/download`,
    );
    expect(dl.status).toBe(200);
    expect(Buffer.compare(dl.body as Buffer, PNG)).toBe(0);
    expect(
      (await other.download(`/tickets/${tk.id}/attachments/${id}/download`))
        .status,
    ).toBe(404);

    const fake = await emp.upload(
      `/tickets/${tk.id}/attachments`,
      'evil.png',
      Buffer.from('<?php echo 1; ?>'),
    );
    expect(fake.status).toBe(422);
    const html = await emp.upload(
      `/tickets/${tk.id}/attachments`,
      'x.html',
      Buffer.from('<script>1</script>'),
    );
    expect(html.status).toBe(422);
    const sneaky = await emp.upload(
      `/tickets/${tk.id}/attachments`,
      '../../etc/passwd.png',
      PNG,
    );
    expect([201, 422]).toContain(sneaky.status);
    if (sneaky.status === 201)
      expect(JSON.stringify(sneaky.body)).not.toContain('..');

    expect(
      (await emp.delete(`/tickets/${tk.id}/attachments/${id}`)).status,
    ).toBe(204);
    expect(
      (await emp.download(`/tickets/${tk.id}/attachments/${id}/download`))
        .status,
    ).toBe(404);
  });

  it('exposes the audit trail as append-only', async () => {
    await expect(
      t.pool.query('update audit_logs set action = action'),
    ).rejects.toThrow();
    await expect(
      t.pool.query('delete from ticket_histories'),
    ).rejects.toThrow();
  });
});
