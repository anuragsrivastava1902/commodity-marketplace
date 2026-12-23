import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma CLI settings. The app itself reads its settings from src/config/env.ts.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // MIGRATE_DATABASE_URL is optional. A cloud database (Neon) gives two addresses: a pooled
    // one for the running app (DATABASE_URL) and a direct one for changing the tables.
    // Prisma commands (migrate, check) use the direct one when it is set.
    url: process.env['MIGRATE_DATABASE_URL'] || process.env['DATABASE_URL'],
  },
});
