import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { rmSync } from 'node:fs';
import { Pool } from 'pg';
import {
  seedAdmin,
  seedDemoData,
  seedMasterData,
} from '../../src/database/seed.js';
import * as schema from '../../src/database/schema.js';

export const TEST_PASSWORD = 'Test-Pass-12345';

export default async function setup(): Promise<void> {
  const url =
    process.env.TEST_DATABASE_URL ??
    process.env.DATABASE_URL ??
    'postgresql://clouddesk:clouddesk_dev_password@localhost:5432/clouddesk_test';
  const dbName = new URL(url).pathname.replace('/', '');
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to wipe database "${dbName}": integration tests need a database whose name ends with _test`,
    );
  }

  const pool = new Pool({ connectionString: url });
  try {
    await pool.query('drop schema if exists public cascade');
    await pool.query('drop schema if exists drizzle cascade');
    await pool.query('create schema public');
    const db = drizzle(pool, { schema });
    await migrate(db, { migrationsFolder: './drizzle' });
    await seedMasterData(db);
    await seedAdmin(db, 'admin@clouddesk.local', TEST_PASSWORD);
    await seedDemoData(db, TEST_PASSWORD);
  } finally {
    await pool.end();
  }
  rmSync('./storage-test', { recursive: true, force: true });
}
