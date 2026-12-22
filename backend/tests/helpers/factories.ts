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

let unitCounter = 0;

// Creates a unit (Litre, Kilogram...) with fake data. Pass `overrides` to change any field.
export async function createTestUnit(
  overrides: Partial<{
    name: string;
    nameHi: string | null;
    symbol: string;
    isActive: boolean;
  }> = {},
) {
  unitCounter += 1;

  return prisma.unit.create({
    data: { name: `Test Unit ${unitCounter}`, symbol: `tu${unitCounter}`, ...overrides },
  });
}

let commodityCounter = 0;

// Creates a commodity. A unit is made when you do not pass `unitId`.
export async function createTestCommodity(
  overrides: Partial<{
    code: string;
    name: string;
    nameHi: string | null;
    unitId: string;
    isActive: boolean;
  }> = {},
) {
  commodityCounter += 1;
  const { unitId, ...fields } = overrides;

  return prisma.commodity.create({
    data: {
      code: `TEST_COMMODITY_${commodityCounter}`,
      name: `Test Commodity ${commodityCounter}`,
      unitId: unitId ?? (await createTestUnit()).id,
      ...fields,
    },
  });
}

let attributeCounter = 0;

// Creates a number attribute for a commodity. A commodity is made when you do not pass
// `commodityId`. Pass `overrides` to change any field (for example `type: 'CHOICE'`).
export async function createTestAttribute(
  overrides: Partial<{
    commodityId: string;
    key: string;
    name: string;
    nameHi: string | null;
    type: 'NUMBER' | 'CHOICE';
    unitLabel: string | null;
    isRequired: boolean;
    min: string | number | null;
    max: string | number | null;
    options: Array<{ value: string; label: string; labelHi?: string }>;
    sortOrder: number;
    isActive: boolean;
  }> = {},
) {
  attributeCounter += 1;
  const { commodityId, ...fields } = overrides;

  return prisma.commodityAttribute.create({
    data: {
      commodityId: commodityId ?? (await createTestCommodity()).id,
      key: `attribute_${attributeCounter}`,
      name: `Test Attribute ${attributeCounter}`,
      type: 'NUMBER',
      ...fields,
    },
  });
}

// Creates a listing. A business (with a village), a commodity and a village for the stock are
// made when you do not pass them. Pass `overrides` to change any field.
export async function createTestListing(
  overrides: Partial<{
    organisationId: string;
    commodityId: string;
    locationId: string;
    quantityTotal: number | string;
    quantityAvailable: number | string;
    pricePerUnit: number | string;
    description: string | null;
    status: 'DRAFT' | 'ACTIVE' | 'PARTIALLY_FULFILLED' | 'SOLD' | 'EXPIRED' | 'CANCELLED';
    publishedAt: Date | null;
    availableUntil: Date | null;
  }> = {},
) {
  const organisation = overrides.organisationId
    ? await prisma.organisation.findUniqueOrThrow({ where: { id: overrides.organisationId } })
    : (await createTestOrganisation()).organisation;

  return prisma.listing.create({
    data: {
      organisationId: organisation.id,
      commodityId: overrides.commodityId ?? (await createTestCommodity()).id,
      locationId: overrides.locationId ?? organisation.locationId,
      quantityTotal: 100,
      quantityAvailable: overrides.quantityTotal ?? 100,
      pricePerUnit: 50,
      ...overrides,
    },
  });
}

// A buyer requirement (Step 2.5). Pass `attributes` to add quality needs.
export async function createTestRequirement(
  overrides: Partial<{
    organisationId: string;
    commodityId: string;
    locationId: string;
    quantity: number | string;
    frequency: 'ONE_TIME' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
    expectedPricePerUnit: number | null;
    description: string | null;
    status: 'ACTIVE' | 'PAUSED' | 'CLOSED' | 'EXPIRED';
    validUntil: Date;
    postedAt: Date;
  }> = {},
) {
  const organisation = overrides.organisationId
    ? await prisma.organisation.findUniqueOrThrow({ where: { id: overrides.organisationId } })
    : (await createTestOrganisation()).organisation;
  const in30Days = new Date(Date.now() + 30 * 24 * 3600 * 1000);

  return prisma.buyRequirement.create({
    data: {
      organisationId: organisation.id,
      commodityId: overrides.commodityId ?? (await createTestCommodity()).id,
      locationId: overrides.locationId ?? organisation.locationId,
      quantity: 100,
      frequency: 'DAILY',
      validUntil: new Date(`${in30Days.toISOString().slice(0, 10)}T00:00:00.000Z`),
      ...overrides,
    },
  });
}
