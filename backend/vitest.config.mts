import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['tests/setup/globalSetup.ts'],
    // Order matters: env.ts must run before perFile.ts loads the app and the database client.
    setupFiles: ['tests/setup/env.ts', 'tests/setup/perFile.ts'],
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Test files share one test database, so run them one after another.
    fileParallelism: false,
    env: { NODE_ENV: 'test', LOG_LEVEL: 'silent' },
  },
});
