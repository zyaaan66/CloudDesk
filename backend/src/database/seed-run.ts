import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.js';
import { seedAdmin, seedDemoData, seedMasterData } from './seed.js';

async function main(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  const pool = new Pool({ connectionString: url });
  const db = drizzle(pool, { schema });
  try {
    await seedMasterData(db);
    console.log('Master data seeded.');

    const email = process.env.SEED_ADMIN_EMAIL;
    const password = process.env.SEED_ADMIN_PASSWORD;
    if (email && password) {
      const created = await seedAdmin(db, email, password);
      console.log(
        created
          ? `Administrator created: ${email}`
          : 'Administrator already exists, skipped.',
      );
    } else {
      console.log(
        'SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: no administrator created.',
      );
    }

    if (process.argv.includes('--demo')) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Demo data must not be seeded in production');
      }
      const demoPassword = process.env.SEED_DEMO_PASSWORD;
      if (!demoPassword) throw new Error('SEED_DEMO_PASSWORD is not set');
      await seedDemoData(db, demoPassword);
      console.log(
        'Demo users seeded (manager/technician/employee@clouddesk.local).',
      );
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
