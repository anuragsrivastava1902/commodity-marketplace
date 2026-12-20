import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ quiet: true });

const databaseUrl = z.string().regex(/^postgres(ql)?:\/\//, 'must start with postgresql://');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: databaseUrl,
  // Used by automated tests only (Step 0.5).
  TEST_DATABASE_URL: databaseUrl.optional(),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  // Default: on in development and test, off in production.
  DOCS_ENABLED: z.enum(['true', 'false']).optional(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error('Invalid settings in .env:');
  for (const issue of result.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = {
  ...result.data,
  DOCS_ENABLED:
    result.data.DOCS_ENABLED !== undefined
      ? result.data.DOCS_ENABLED === 'true'
      : result.data.NODE_ENV !== 'production',
};
