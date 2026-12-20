import { spawnSync } from 'node:child_process';
import { getSafeTestDatabaseUrl } from './testDatabase';

// Runs once before all tests: checks the test database is safe and applies all migrations.
export default function globalSetup() {
  const testUrl = getSafeTestDatabaseUrl(true);

  const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: testUrl },
  });

  if (result.status !== 0) {
    throw new Error('Could not apply migrations to the test database.');
  }
}
