import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma CLI settings. The app itself reads its settings from src/config/env.ts.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env['DATABASE_URL'],
  },
});
