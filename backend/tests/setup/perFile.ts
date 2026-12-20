import { afterAll, beforeEach } from 'vitest';
import { prisma } from '../../src/config/prisma';
import { resetDatabase } from '../helpers/db';

// Every test starts with empty tables.
beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});
