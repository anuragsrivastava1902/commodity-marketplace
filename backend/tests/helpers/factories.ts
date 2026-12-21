import { prisma } from '../../src/config/prisma';

let counter = 0;

// Creates a user with fake data. Pass `overrides` to change any field.
export async function createTestUser(
  overrides: Partial<{
    phone: string;
    name: string;
    passwordHash: string;
    systemRole: 'USER' | 'ADMIN';
    isActive: boolean;
    createdAt: Date;
  }> = {},
) {
  counter += 1;

  return prisma.user.create({
    data: {
      // A valid phone: 10 digits, the first digit is 9.
      phone: `99990${String(counter).padStart(5, '0')}`,
      name: `Test User ${counter}`,
      passwordHash: 'not-a-real-hash',
      ...overrides,
    },
  });
}
