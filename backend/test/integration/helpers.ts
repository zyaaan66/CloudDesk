import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { Server } from 'node:http';
import { Pool } from 'pg';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { PG_POOL } from '../../src/database/database.module.js';

export const PASSWORD = 'Test-Pass-12345';
export const ORIGIN = 'http://localhost:3000';

export interface TestApp {
  app: INestApplication;
  pool: Pool;
  client: () => Client;
  close: () => Promise<void>;
}

export async function createApp(): Promise<TestApp> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();
  const server = app.getHttpServer() as Server;
  return {
    app,
    pool: app.get<Pool>(PG_POOL),
    client: () => new Client(server),
    close: () => app.close(),
  };
}

export interface Res<T = any> {
  status: number;
  body: T;
  headers: Record<string, string>;
}

/** A browser-like client: keeps the session cookie and sends the CSRF token. */
export class Client {
  private agent: ReturnType<typeof request.agent>;
  csrf = '';
  userId = 0;

  constructor(server: Server) {
    this.agent = request.agent(server);
  }

  async login(email: string, password = PASSWORD): Promise<Res> {
    const res = await this.agent
      .post('/api/v1/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password });
    if (res.status === 200) {
      this.csrf = res.body.data.csrf_token;
      this.userId = res.body.data.user.id;
    }
    return res as unknown as Res;
  }

  private req(
    method: 'get' | 'post' | 'put' | 'patch' | 'delete',
    path: string,
  ) {
    const r = this.agent[method](`/api/v1${path}`).set('Origin', ORIGIN);
    return method === 'get' ? r : r.set('X-CSRF-Token', this.csrf);
  }

  get = (path: string): Promise<Res> =>
    this.req('get', path) as unknown as Promise<Res>;
  post = (path: string, body: object = {}): Promise<Res> =>
    this.req('post', path).send(body) as unknown as Promise<Res>;
  put = (path: string, body: object = {}): Promise<Res> =>
    this.req('put', path).send(body) as unknown as Promise<Res>;
  patch = (path: string, body: object = {}): Promise<Res> =>
    this.req('patch', path).send(body) as unknown as Promise<Res>;
  delete = (path: string): Promise<Res> =>
    this.req('delete', path) as unknown as Promise<Res>;

  upload(path: string, filename: string, content: Buffer): Promise<Res> {
    return this.req('post', path).attach(
      'file',
      content,
      filename,
    ) as unknown as Promise<Res>;
  }
  download(path: string): Promise<Res> {
    return this.req('get', path)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      }) as unknown as Promise<Res>;
  }

  /** Raw request without CSRF/Origin, to test the guards themselves. */
  raw() {
    return this.agent;
  }
}

export async function loginAs(t: TestApp, email: string): Promise<Client> {
  const c = t.client();
  const res = await c.login(email);
  if (res.status !== 200)
    throw new Error(`login failed for ${email}: ${res.status}`);
  return c;
}

export const USERS = {
  admin: 'admin@clouddesk.local',
  manager: 'manager@clouddesk.local',
  technician: 'technician@clouddesk.local',
  employee: 'employee@clouddesk.local',
};

// ------------------------------------------------------------ test fixtures
let counter = 0;
export const uniq = (prefix: string): string =>
  `${prefix}-${Date.now().toString(36)}-${++counter}`;

export async function roleId(admin: Client, name: string): Promise<number> {
  const res = await admin.get('/roles');
  return res.body.data.find((r: { name: string }) => r.name === name)
    .id as number;
}

export async function deptId(admin: Client, code: string): Promise<number> {
  const res = await admin.get(`/departments?search=${code}&per_page=100`);
  return res.body.data.find((d: { code: string }) => d.code === code)
    .id as number;
}

/** Creates a user through the API and returns its id and e-mail. */
export async function createUser(
  admin: Client,
  role: 'employee' | 'technician' | 'it_manager' | 'super_admin',
  department = 'FIN',
): Promise<{ id: number; email: string }> {
  const email = `${uniq(role)}@clouddesk.local`.replace(/_/g, '-');
  const res = await admin.post('/users', {
    name: `Test ${role}`,
    email,
    password: PASSWORD,
    department_id: await deptId(admin, department),
    role_ids: [await roleId(admin, role)],
  });
  if (res.status !== 201)
    throw new Error(`createUser failed: ${JSON.stringify(res.body)}`);
  return { id: res.body.data.id, email };
}

export interface Lookups {
  categoryId: number;
  priority: Record<string, number>;
}

export async function lookups(c: Client): Promise<Lookups> {
  const [cats, pris] = await Promise.all([
    c.get('/ticket-categories'),
    c.get('/ticket-priorities'),
  ]);
  return {
    categoryId: cats.body.data[0].id,
    priority: Object.fromEntries(
      pris.body.data.map((p: { code: string; id: number }) => [p.code, p.id]),
    ),
  };
}

export async function newTicket(
  c: Client,
  l: Lookups,
  over: Record<string, unknown> = {},
): Promise<any> {
  const res = await c.post('/tickets', {
    title: 'Cannot access email',
    description: 'Outlook keeps asking for the password.',
    category_id: l.categoryId,
    priority_id: l.priority.medium,
    ...over,
  });
  if (res.status !== 201)
    throw new Error(`newTicket failed: ${JSON.stringify(res.body)}`);
  return res.body.data;
}

/** A minimal valid PNG (1x1 pixel). */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);
