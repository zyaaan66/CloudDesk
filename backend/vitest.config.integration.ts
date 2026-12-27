import { defineConfig } from 'vitest/config';

/**
 * Integration tests run against a REAL PostgreSQL database.
 * The database name must end with `_test`: the global setup wipes it.
 *   DATABASE_URL=postgresql://user:pass@localhost:5432/clouddesk_test
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    globalSetup: ['test/integration/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
    env: {
      TZ: 'UTC',
      NODE_ENV: 'test',
      PORT: '8000',
      FRONTEND_URL: 'http://localhost:3000',
      STORAGE_DIR: './storage-test',
      SLA_SCHEDULER_ENABLED: 'false',
      THROTTLE_LIMIT: '100000',
      AUTH_THROTTLE_LIMIT: '100000',
      DATABASE_URL:
        process.env.TEST_DATABASE_URL ??
        process.env.DATABASE_URL ??
        'postgresql://clouddesk:clouddesk_dev_password@localhost:5432/clouddesk_test',
    },
  },
});
