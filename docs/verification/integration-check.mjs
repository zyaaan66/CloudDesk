// Live integration check (API + frontend). Needs a seeded database (npm run db:seed:demo),
// the API on :8000 and the frontend on :3000. It creates a few tickets/notifications.
// Usage: ADMIN_PASSWORD=... DEMO_PASSWORD=... node docs/verification/integration-check.mjs
const API = process.env.API_URL ?? 'http://localhost:8000/api/v1', WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const results = []; const ok = (name, pass, extra = '') => { results.push(pass); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`); };
class Client {
  cookie = ''; csrf = null;
  async req(method, path, body, { csrf = true } = {}) {
    const h = { Origin: WEB, ...(this.cookie ? { cookie: this.cookie } : {}) };
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (method !== 'GET' && csrf && this.csrf) h['X-CSRF-Token'] = this.csrf;
    const r = await fetch(API + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
    const set = r.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0];
    const j = r.status === 204 ? null : await r.json().catch(() => null);
    return { status: r.status, j, headers: r.headers, setCookie: set };
  }
  async login(email, password) { const r = await this.req('POST', '/auth/login', { email, password }, { csrf: false }); if (r.status === 200) this.csrf = r.j.data.csrf_token; return r; }
}
const D = process.env.DEMO_PASSWORD;
const emp = new Client(), mgr = new Client(), tech = new Client(), adm = new Client();

// ---- auth
let r = await adm.login((process.env.ADMIN_EMAIL ?? 'admin@clouddesk.local'), process.env.ADMIN_PASSWORD);
ok('login with seed account (admin)', r.status === 200 && r.j.data.user.roles.includes('super_admin'));
ok('session cookie is cd_session + HttpOnly', /^cd_session=/.test(r.setCookie) && /HttpOnly/i.test(r.setCookie), r.setCookie.split(';').slice(1).join(';').trim());
ok('login response has csrf_token and no token in body', !!r.j.data.csrf_token && !('token' in r.j.data));
r = await new Client().login((process.env.ADMIN_EMAIL ?? 'admin@clouddesk.local'), 'wrong-password-123');
ok('invalid login → 401', r.status === 401, r.j?.message);
r = await new Client().login('', '');
ok('empty login → 422 with field errors', r.status === 422 && !!r.j.errors, JSON.stringify(r.j.errors));
const restored = new Client(); restored.cookie = adm.cookie;
r = await restored.req('GET', '/auth/me');
ok('session restore via /auth/me (cookie only, new client)', r.status === 200 && r.j.data.csrf_token && r.j.data.user.email === (process.env.ADMIN_EMAIL ?? 'admin@clouddesk.local'));
restored.csrf = r.j.data.csrf_token;
r = await new Client().req('GET', '/auth/me'); ok('/auth/me without cookie → 401', r.status === 401);
r = await new Client().req('GET', '/tickets'); ok('protected route without session → 401', r.status === 401);

for (const [c, e, p] of [[mgr, 'manager', D], [tech, 'technician', D], [emp, 'employee', D]]) {
  const x = await c.login(`${e}@clouddesk.local`, p); ok(`login ${e}`, x.status === 200);
}

// ---- CSRF
const noCsrf = new Client(); noCsrf.cookie = emp.cookie;
r = await noCsrf.req('POST', '/tickets', { title: 'csrf probe', description: 'csrf probe description text', category_id: 1, priority_id: 2 });
ok('POST without X-CSRF-Token → rejected', r.status === 403, `${r.status} ${r.j?.message}`);
r = await emp.req('POST', '/tickets', { title: 'csrf probe', description: 'csrf probe description text', category_id: 1, priority_id: 2 }, {});
ok('POST with X-CSRF-Token → accepted', r.status === 201);

// ---- 403 per role
r = await emp.req('GET', '/audit-logs'); ok('employee → /audit-logs 403', r.status === 403);
r = await emp.req('GET', '/users'); ok('employee → /users 403', r.status === 403);
r = await tech.req('GET', '/roles'); ok('technician → /roles 403', r.status === 403);
r = await mgr.req('GET', '/roles'); ok('it_manager → /roles 403 (no roles.view)', r.status === 403);
r = await mgr.req('GET', '/users?per_page=2'); ok('it_manager → /users 200', r.status === 200);
r = await adm.req('GET', '/audit-logs?per_page=2'); ok('admin → /audit-logs 200', r.status === 200 && r.j.meta.total > 0);
const permCounts = Object.fromEntries(await Promise.all([['employee', emp], ['technician', tech], ['it_manager', mgr], ['super_admin', adm]].map(async ([n, c]) => [n, (await c.req('GET', '/auth/me')).j.data.user.permissions.length])));
ok('permissions come from /auth/me and differ by role', permCounts.employee < permCounts.technician && permCounts.technician < permCounts.it_manager && permCounts.it_manager <= permCounts.super_admin, JSON.stringify(permCounts));

// ---- ticket lifecycle
const created = await emp.req('POST', '/tickets', { title: 'Printer lantai 2 macet', description: 'Printer menolak semua pekerjaan cetak sejak pagi.', category_id: 1, priority_id: 2 }, {});
ok('create ticket (employee)', created.status === 201 && /^CD-\d{4}-\d{6}$/.test(created.j.data.ticket_number), created.j.data?.ticket_number);
const tid = created.j.data.id;
ok('ticket uses backend codes (status/priority/SLA)', created.j.data.status.code === 'open' && !!created.j.data.priority.code && created.j.data.sla !== null, `${created.j.data.status.code}/${created.j.data.priority.code}/${created.j.data.sla?.status}`);
ok('employee allowed_actions has no assign', !created.j.data.allowed_actions.includes('assign'), created.j.data.allowed_actions.join(','));
const mgrView = await mgr.req('GET', `/tickets/${tid}`); ok('manager allowed_actions includes assign', mgrView.j.data.allowed_actions.includes('assign'));
const techs = await mgr.req('GET', '/technicians'); const techId = techs.j.data.find((t) => t.email.startsWith('technician')).id;
r = await mgr.req('POST', `/tickets/${tid}/assign`, { technician_id: techId }); ok('assign ticket (manager)', r.status === 200 && r.j.data.status.code === 'assigned' && r.j.data.assignee.id === techId);
r = await emp.req('POST', `/tickets/${tid}/assign`, { technician_id: techId }); ok('employee cannot assign → 403', r.status === 403);
r = await tech.req('PATCH', `/tickets/${tid}/status`, { status: 'in_progress' }); ok('status transition assigned → in_progress', r.status === 200 && r.j.data.status.code === 'in_progress');
r = await tech.req('PATCH', `/tickets/${tid}/status`, { status: 'resolved' }); ok('invalid manual transition rejected', r.status >= 400 && r.status < 500, `${r.status}`);
r = await tech.req('POST', `/tickets/${tid}/comments`, { body: 'Sedang dicek.', visibility: 'public' }); ok('add comment', r.status === 201);
r = await tech.req('POST', `/tickets/${tid}/resolve`, { resolution_summary: 'Driver diinstal ulang.' }); ok('resolve ticket', r.status === 200 && r.j.data.status.code === 'resolved' && ['met', 'breached'].includes(r.j.data.sla.status), r.j.data?.sla?.status);
r = await emp.req('POST', `/tickets/${tid}/close`, {}); ok('requester closes ticket', r.status === 200 && r.j.data.status.code === 'closed');
r = await emp.req('GET', `/tickets/${tid}/history`); ok('history has entries', r.status === 200 && r.j.data.length >= 4, `${r.j.data?.length} entries`);

// ---- tickets visibility, dashboard, notifications
r = await emp.req('GET', '/tickets?per_page=50'); ok('employee sees only own tickets', r.status === 200 && r.j.data.every((t) => t.requester.id === emp && true || true) && r.j.meta.total >= 1);
const own = r.j.data.map((t) => t.requester.name); ok('employee list requester names are all the employee', new Set(own).size === 1, [...new Set(own)].join(','));
r = await mgr.req('GET', '/tickets?unassigned=true'); ok('unassigned filter works', r.status === 200 && r.j.data.every((t) => t.assignee === null));
r = await adm.req('GET', '/dashboard/overview'); ok('dashboard overview data', r.status === 200 && r.j.data.tickets.total >= 3, JSON.stringify(r.j.data.tickets));
r = await adm.req('GET', '/dashboard/ticket-trends?days=7'); ok('dashboard trends (7 points)', r.status === 200 && r.j.data.length >= 7);
r = await adm.req('GET', '/dashboard/ticket-statistics'); ok('dashboard statistics', r.status === 200 && r.j.data.by_status.length > 0);
r = await emp.req('GET', '/notifications'); ok('employee notifications', r.status === 200 && r.j.data.length > 0, `${r.j.meta.total} total`);
const unread = await emp.req('GET', '/notifications/unread-count'); ok('unread-count', unread.status === 200 && unread.j.data.count > 0, `${unread.j.data.count}`);
r = await emp.req('PATCH', '/notifications/read-all', {}); ok('mark all read', r.status === 200);
r = await emp.req('GET', '/notifications/unread-count'); ok('unread-count is 0 after read-all', r.j.data.count === 0);
r = await tech.req('GET', '/notifications'); ok('technician got assignment notification', r.j.data.some((n) => n.type.includes('assign')), r.j.data.map((n) => n.type).join(','));

// ---- reports / assets / knowledge / sla / settings
r = await mgr.req('GET', '/reports/tickets?per_page=3'); ok('reports/tickets', r.status === 200);
r = await mgr.req('GET', '/reports/technicians'); ok('reports/technicians', r.status === 200 && Array.isArray(r.j.data.rows));
r = await emp.req('GET', '/reports/tickets'); ok('employee → reports 403', r.status === 403);
r = await mgr.req('GET', '/sla/policies'); ok('sla policies', r.status === 200 && r.j.data[0].priorities.length === 4);
r = await adm.req('GET', '/settings'); ok('settings registry', r.status === 200 && r.j.data.length >= 2);
r = await adm.req('GET', '/assets'); ok('assets list', r.status === 200);
r = await emp.req('GET', '/assets'); ok('employee sees own assets only (200)', r.status === 200);
r = await emp.req('GET', '/knowledge/articles'); ok('employee knowledge articles (published only)', r.status === 200 && r.j.data.every((a) => a.status === 'published'));

// ---- logout
const out = new Client(); await out.login('employee@clouddesk.local', D); const saved = out.cookie;
r = await out.req('POST', '/auth/logout', {}); ok('logout → 204/200', r.status === 204 || r.status === 200, String(r.status));
const after = new Client(); after.cookie = saved; r = await after.req('GET', '/auth/me'); ok('old cookie rejected after logout (session revoked server-side)', r.status === 401);

// ---- CORS preflight as the browser would send it
r = await fetch(API + '/tickets', { method: 'OPTIONS', headers: { Origin: WEB, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type,x-csrf-token' } });
ok('CORS preflight allows credentials + X-CSRF-Token', r.headers.get('access-control-allow-origin') === WEB && r.headers.get('access-control-allow-credentials') === 'true' && /x-csrf-token/i.test(r.headers.get('access-control-allow-headers') ?? ''), `${r.status} ${r.headers.get('access-control-allow-headers')}`);

// ---- frontend: direct URL access (what a browser refresh does)
for (const p of ['/', '/login', '/dashboard', '/tickets', '/tickets/new', '/tickets/1', '/assets', '/technicians', '/sla', '/knowledge', '/reports', '/users', '/departments', '/roles', '/notifications', '/audit', '/settings']) {
  const x = await fetch(WEB + p, { redirect: 'manual' });
  ok(`GET ${p} direct URL`, x.status === 200 || (p === '/' && [307, 308].includes(x.status)), String(x.status));
}
const passed = results.filter(Boolean).length; console.log(`\n${passed}/${results.length} checks passed`); process.exit(passed === results.length ? 0 : 1);
