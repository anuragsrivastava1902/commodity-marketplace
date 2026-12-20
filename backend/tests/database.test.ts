import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma';
import { createTestUser } from './helpers/factories';

describe('test database', () => {
  it('can save and read a user', async () => {
    const user = await createTestUser({ phone: '+919999900001', name: 'Asha' });

    const found = await prisma.user.findUnique({ where: { id: user.id } });

    expect(found?.name).toBe('Asha');
    expect(found?.systemRole).toBe('USER');
    expect(found?.isActive).toBe(true);
  });

  it('rejects a second user with the same phone', async () => {
    await createTestUser({ phone: '+919999900002' });

    await expect(createTestUser({ phone: '+919999900002' })).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  // The two tests above each saved users. If cleaning works, the table is empty again here.
  it('starts every test with empty tables', async () => {
    expect(await prisma.user.count()).toBe(0);
  });
});
