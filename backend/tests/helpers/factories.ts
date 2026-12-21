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

let locationCounter = 0;

// Creates a place with fake data. Pass `overrides` to change any field.
// Make a tree like this: const state = await createTestLocation({ type: 'STATE' });
//                        const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
export async function createTestLocation(
  overrides: Partial<{
    name: string;
    nameHi: string | null;
    type: 'STATE' | 'DISTRICT' | 'BLOCK' | 'VILLAGE';
    parentId: string | null;
    isActive: boolean;
    code: string | null;
  }> = {},
) {
  locationCounter += 1;

  return prisma.location.create({
    data: {
      name: `Place ${locationCounter}`,
      type: 'STATE',
      ...overrides,
    },
  });
}

let organisationCounter = 0;

// Creates a business with its owner. A village (with its parents) and an owner are made when
// you do not pass them. Pass `overrides` to change any field.
export async function createTestOrganisation(
  overrides: Partial<{
    name: string;
    businessType:
      'FARMER' | 'COLLECTION_CENTRE' | 'TRADER' | 'WHOLESALER' | 'DAIRY' | 'PROCESSING_COMPANY';
    phone: string;
    locationId: string;
    isActive: boolean;
    ownerId: string;
  }> = {},
) {
  organisationCounter += 1;
  const { ownerId, locationId, ...fields } = overrides;

  let villageId = locationId;
  if (!villageId) {
    const state = await createTestLocation({ type: 'STATE' });
    const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
    const block = await createTestLocation({ type: 'BLOCK', parentId: district.id });
    villageId = (await createTestLocation({ type: 'VILLAGE', parentId: block.id })).id;
  }
  const owner = ownerId ? { id: ownerId } : await createTestUser();

  const organisation = await prisma.organisation.create({
    data: {
      name: `Test Business ${organisationCounter}`,
      businessType: 'FARMER',
      phone: '9876543210',
      locationId: villageId,
      members: { create: { userId: owner.id, role: 'OWNER' } },
      ...fields,
    },
  });
  return { organisation, owner };
}
