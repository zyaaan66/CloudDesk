import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // ConfigModule validates the environment when app.module.ts is imported,
    // which happens before any beforeAll() hook runs. The variables therefore
    // have to exist before the test file is loaded, so the e2e suite never
    // depends on a developer's local .env file.
    env: {
      TZ: 'UTC',
      NODE_ENV: 'test',
      PORT: '8000',
      DATABASE_URL: 'postgresql://clouddesk:test@localhost:5432/clouddesk_test',
      FRONTEND_URL: 'http://localhost:3000',
    },
  },
});
