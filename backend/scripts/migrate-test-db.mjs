// Applies all migrations to the TEST database (TEST_DATABASE_URL).
import 'dotenv/config';
import { spawnSync } from 'node:child_process';

const testUrl = process.env.TEST_DATABASE_URL;

if (!testUrl) {
  console.error('TEST_DATABASE_URL is not set in backend/.env');
  process.exit(1);
}

const result = spawnSync('npx', ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: testUrl },
});

process.exit(result.status ?? 1);
