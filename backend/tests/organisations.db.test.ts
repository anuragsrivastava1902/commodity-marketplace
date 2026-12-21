import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma';
import { createTestLocation, createTestOrganisation, createTestUser } from './helpers/factories';

async function makeVillage(name = 'Amhata') {
  const state = await createTestLocation({ name: `State ${name}`, type: 'STATE' });
  const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
  const block = await createTestLocation({ type: 'BLOCK', parentId: district.id });
  return createTestLocation({ name, type: 'VILLAGE', parentId: block.id });
}

describe('organisations tables', () => {
  it('saves a business with its defaults and its owner', async () => {
    const { organisation, owner } = await createTestOrganisation({ businessType: 'DAIRY' });

    expect(organisation).toMatchObject({ businessType: 'DAIRY', isActive: true });
    expect(organisation.createdAt).toBeInstanceOf(Date);
    const members = await prisma.organisationMember.findMany({
      where: { organisationId: organisation.id },
    });
    expect(members).toHaveLength(1);
    expect(members[0]).toMatchObject({ userId: owner.id, role: 'OWNER' });
  });

  it('gives a member the role MEMBER when no role is given', async () => {
    const { organisation } = await createTestOrganisation();
    const other = await createTestUser();

    // (A second member is not allowed by the app yet, so use a second business to test the default.)
    const second = await createTestOrganisation();
    await prisma.organisationMember.deleteMany({
      where: { organisationId: second.organisation.id },
    });
    const member = await prisma.organisationMember.create({
      data: { organisationId: second.organisation.id, userId: other.id },
    });

    expect(member.role).toBe('MEMBER');
    expect(organisation.id).not.toBe(second.organisation.id);
  });

  it('refuses the same name twice at the same place', async () => {
    const village = await makeVillage();
    await createTestOrganisation({ name: 'Shree Dairy', locationId: village.id });

    await expect(
      createTestOrganisation({ name: 'Shree Dairy', locationId: village.id }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('allows the same name at another place', async () => {
    const one = await makeVillage('Amhata');
    const two = await makeVillage('Bari');
    await createTestOrganisation({ name: 'Shree Dairy', locationId: one.id });

    const second = await createTestOrganisation({ name: 'Shree Dairy', locationId: two.id });

    expect(second.organisation.name).toBe('Shree Dairy');
  });

  it('does not see letter case (the service has to check it)', async () => {
    const village = await makeVillage();
    await createTestOrganisation({ name: 'Shree Dairy', locationId: village.id });

    const other = await createTestOrganisation({ name: 'SHREE DAIRY', locationId: village.id });

    expect(other.organisation.name).toBe('SHREE DAIRY');
  });

  it('refuses a person in two businesses (one business per person)', async () => {
    const { owner } = await createTestOrganisation();

    await expect(createTestOrganisation({ ownerId: owner.id })).rejects.toMatchObject({
      code: 'P2002',
    });
    // The second business was not left behind.
    expect(await prisma.organisation.count()).toBe(1);
  });

  it('refuses the same person twice in one business', async () => {
    const { organisation, owner } = await createTestOrganisation();

    await expect(
      prisma.organisationMember.create({
        data: { organisationId: organisation.id, userId: owner.id, role: 'MEMBER' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('refuses a business at a place that does not exist', async () => {
    const user = await createTestUser();

    await expect(
      prisma.organisation.create({
        data: {
          name: 'Lost Dairy',
          businessType: 'DAIRY',
          phone: '9876543210',
          locationId: '00000000-0000-7000-8000-000000000000',
          members: { create: { userId: user.id, role: 'OWNER' } },
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('refuses to delete a user, a place or a business that is in use', async () => {
    const { organisation, owner } = await createTestOrganisation();

    await expect(prisma.user.delete({ where: { id: owner.id } })).rejects.toMatchObject({
      code: 'P2003',
    });
    await expect(
      prisma.location.delete({ where: { id: organisation.locationId } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.organisation.delete({ where: { id: organisation.id } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await prisma.organisation.count()).toBe(1);
    expect(await prisma.organisationMember.count()).toBe(1);
  });

  it('refuses a business type or a role that is not in the list', async () => {
    const village = await makeVillage();
    const user = await createTestUser();

    await expect(
      prisma.organisation.create({
        data: {
          name: 'X Co',
          businessType: 'BANK' as never,
          phone: '9876543210',
          locationId: village.id,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.organisationMember.create({
        data: {
          organisationId: '00000000-0000-7000-8000-000000000000',
          userId: user.id,
          role: 'BOSS' as never,
        },
      }),
    ).rejects.toThrow();
  });

  it('is emptied by resetDatabase() between tests (first part)', async () => {
    await createTestOrganisation();
    expect(await prisma.organisation.count()).toBe(1);
  });

  it('is emptied by resetDatabase() between tests (second part)', async () => {
    expect(await prisma.organisation.count()).toBe(0);
    expect(await prisma.organisationMember.count()).toBe(0);
  });
});
