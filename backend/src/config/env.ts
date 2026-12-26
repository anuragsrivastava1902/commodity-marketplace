import dotenv from 'dotenv';
import { z } from 'zod';
import { parseCorsOrigins } from './corsOrigins';
import { vapidProblem } from './vapid';

dotenv.config({ quiet: true });

const databaseUrl = z.string().regex(/^postgres(ql)?:\/\//, 'must start with postgresql://');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: databaseUrl,
    // Used by automated tests only (Step 0.5).
    TEST_DATABASE_URL: databaseUrl.optional(),
    // The website address that may call the API. Several can be given, separated by commas.
    CORS_ORIGIN: z
      .string()
      .default('http://localhost:5173')
      .superRefine((value, ctx) => {
        const { error } = parseCorsOrigins(value);
        if (error) ctx.addIssue({ code: 'custom', message: error });
      }),
    // Default: on in development and test, off in production.
    DOCS_ENABLED: z.enum(['true', 'false']).optional(),
    // Secret used to sign login tokens. No default on purpose: it must be set in .env.
    JWT_SECRET: z.string().min(32, 'must be at least 32 characters (use a long random text)'),
    // How long a login token works, for example 7d, 12h or 30m.
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^\d+[smhd]$/, 'must look like 30m, 12h or 7d')
      .default('7d'),
    // How slow password hashing is. Higher is safer but slower. Tests use a low number.
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    // Slow down people who try many passwords or make many accounts. On by default.
    RATE_LIMIT_ENABLED: z.enum(['true', 'false']).default('true'),
    // How many proxy servers are in front of the API (0 = none). Needed to see the real IP of
    // a person when the API is hosted behind a proxy or load balancer. See the README.
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    // Browser push alerts (Step 3B). All three, or none (then push is off). The private key is a
    // SECRET: only in the hosting settings, never in Git. See docs/deployment/push-setup.md.
    VAPID_PUBLIC_KEY: z.string().trim().optional(),
    VAPID_PRIVATE_KEY: z.string().trim().optional(),
    VAPID_SUBJECT: z.string().trim().optional(),
  })
  .superRefine((value, ctx) => {
    const problem = vapidProblem({
      VAPID_PUBLIC_KEY: value.VAPID_PUBLIC_KEY || undefined,
      VAPID_PRIVATE_KEY: value.VAPID_PRIVATE_KEY || undefined,
      VAPID_SUBJECT: value.VAPID_SUBJECT || undefined,
    });
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['VAPID_PUBLIC_KEY'] });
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
  // The same setting as a list (never empty: it was checked above).
  CORS_ORIGINS: parseCorsOrigins(result.data.CORS_ORIGIN).origins,
  RATE_LIMIT_ENABLED: result.data.RATE_LIMIT_ENABLED === 'true',
  // Push is on only when all three settings are given (checked above).
  PUSH_ENABLED: Boolean(
    result.data.VAPID_PUBLIC_KEY && result.data.VAPID_PRIVATE_KEY && result.data.VAPID_SUBJECT,
  ),
  DOCS_ENABLED:
    result.data.DOCS_ENABLED !== undefined
      ? result.data.DOCS_ENABLED === 'true'
      : result.data.NODE_ENV !== 'production',
};
