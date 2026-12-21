import { describe, expect, it } from 'vitest';
import { prisma } from '../src/config/prisma';
import {
  createTestAttribute,
  createTestCommodity,
  createTestListing,
  createTestLocation,
  createTestOrganisation,
  createTestUser,
} from './helpers/factories';

// The code of a Prisma error is on the error itself (P2002 unique, P2003 foreign key).
// A check rule from the migration shows up as a raw database error.
const checkRuleName = (name: string) =>
  expect.objectContaining({ message: expect.stringContaining(name) });

describe('listings', () => {
  it('saves a listing with its defaults and exact decimals', async () => {
    const listing = await createTestListing({
      quantityTotal: '12.5',
      pricePerUnit: '49.99',
      description: 'Fresh cow milk, दूध',
    });

    const saved = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });

    expect(saved.status).toBe('DRAFT');
    expect(saved.publishedAt).toBeNull();
    expect(saved.quantityTotal.toString()).toBe('12.5');
    expect(saved.quantityAvailable.toString()).toBe('12.5');
    expect(saved.pricePerUnit.toString()).toBe('49.99');
    expect(saved.description).toBe('Fresh cow milk, दूध');
    expect(saved.createdAt).toBeInstanceOf(Date);
  });

  it('keeps three decimals of quantity exactly', async () => {
    const listing = await createTestListing({ quantityTotal: '0.001' });

    expect(
      (
        await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })
      ).quantityTotal.toString(),
    ).toBe('0.001');
  });

  it('refuses a quantity of 0 or less (check rule)', async () => {
    await expect(createTestListing({ quantityTotal: 0 })).rejects.toThrow(
      checkRuleName('listings_quantity_total_positive'),
    );
    await expect(createTestListing({ quantityTotal: -5 })).rejects.toThrow();
  });

  it('refuses a negative available quantity and one above the total (check rules)', async () => {
    await expect(createTestListing({ quantityTotal: 10, quantityAvailable: -1 })).rejects.toThrow(
      checkRuleName('listings_quantity_available_not_negative'),
    );
    await expect(createTestListing({ quantityTotal: 10, quantityAvailable: 11 })).rejects.toThrow(
      checkRuleName('listings_quantity_available_within_total'),
    );
  });

  it('accepts available 0 and available equal to the total', async () => {
    await expect(
      createTestListing({ quantityTotal: 10, quantityAvailable: 0 }),
    ).resolves.toBeTruthy();
    await expect(
      createTestListing({ quantityTotal: 10, quantityAvailable: 10 }),
    ).resolves.toBeTruthy();
  });

  it('refuses a price of 0 or below (check rule)', async () => {
    await expect(createTestListing({ pricePerUnit: 0 })).rejects.toThrow(
      checkRuleName('listings_price_positive'),
    );
    await expect(createTestListing({ pricePerUnit: -1 })).rejects.toThrow();
  });

  it('refuses a made-up business, commodity or village', async () => {
    const { organisation } = await createTestOrganisation();
    const unknown = '0190aaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';
    const base = {
      organisationId: organisation.id,
      commodityId: (await createTestCommodity()).id,
      locationId: organisation.locationId,
      quantityTotal: 10,
      quantityAvailable: 10,
      pricePerUnit: 5,
    };

    await expect(
      prisma.listing.create({ data: { ...base, organisationId: unknown } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.listing.create({ data: { ...base, commodityId: unknown } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.listing.create({ data: { ...base, locationId: unknown } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('can be saved with another village than the business village', async () => {
    const { organisation } = await createTestOrganisation();
    const other = await createTestLocation({ type: 'STATE' });

    const listing = await createTestListing({
      organisationId: organisation.id,
      locationId: other.id,
    });

    expect(listing.locationId).toBe(other.id);
  });

  it('keeps a business, a commodity and a village from being deleted while a listing uses them', async () => {
    const listing = await createTestListing();

    await expect(
      prisma.organisation.delete({ where: { id: listing.organisationId } }),
    ).rejects.toThrow();
    await expect(prisma.commodity.delete({ where: { id: listing.commodityId } })).rejects.toThrow();
    await expect(prisma.location.delete({ where: { id: listing.locationId } })).rejects.toThrow();
  });

  it('keeps all six statuses', async () => {
    for (const status of [
      'DRAFT',
      'ACTIVE',
      'PARTIALLY_FULFILLED',
      'SOLD',
      'EXPIRED',
      'CANCELLED',
    ] as const) {
      const listing = await createTestListing({ status });
      expect(listing.status).toBe(status);
    }
    await expect(createTestListing({ status: 'DELETED' as never })).rejects.toThrow();
  });
});

describe('listing values', () => {
  async function listingWithAttribute(type: 'NUMBER' | 'CHOICE' = 'NUMBER') {
    const commodity = await createTestCommodity();
    const attribute = await createTestAttribute({ commodityId: commodity.id, type });
    const listing = await createTestListing({ commodityId: commodity.id });
    return { listing, attribute };
  }

  it('saves a number value and a choice value and reads them back exactly', async () => {
    const commodity = await createTestCommodity();
    const fat = await createTestAttribute({ commodityId: commodity.id, type: 'NUMBER' });
    const kind = await createTestAttribute({ commodityId: commodity.id, type: 'CHOICE' });
    const listing = await createTestListing({ commodityId: commodity.id });

    await prisma.listingAttribute.createMany({
      data: [
        { listingId: listing.id, attributeId: fat.id, numberValue: '4.5' },
        { listingId: listing.id, attributeId: kind.id, choiceValue: 'cow' },
      ],
    });

    const values = await prisma.listingAttribute.findMany({ where: { listingId: listing.id } });
    expect(values.find((v) => v.attributeId === fat.id)?.numberValue?.toString()).toBe('4.5');
    expect(values.find((v) => v.attributeId === kind.id)?.choiceValue).toBe('cow');
  });

  it('refuses a value with both a number and a choice, and one with neither (check rule)', async () => {
    const { listing, attribute } = await listingWithAttribute();

    await expect(
      prisma.listingAttribute.create({
        data: {
          listingId: listing.id,
          attributeId: attribute.id,
          numberValue: 1,
          choiceValue: 'a',
        },
      }),
    ).rejects.toThrow(checkRuleName('listing_attributes_one_value'));
    await expect(
      prisma.listingAttribute.create({
        data: { listingId: listing.id, attributeId: attribute.id },
      }),
    ).rejects.toThrow(checkRuleName('listing_attributes_one_value'));
  });

  it('refuses the same attribute twice for one listing, but allows it for two listings', async () => {
    const { listing, attribute } = await listingWithAttribute();
    const second = await createTestListing({ commodityId: listing.commodityId });
    await prisma.listingAttribute.create({
      data: { listingId: listing.id, attributeId: attribute.id, numberValue: 1 },
    });

    await expect(
      prisma.listingAttribute.create({
        data: { listingId: listing.id, attributeId: attribute.id, numberValue: 2 },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.listingAttribute.create({
        data: { listingId: second.id, attributeId: attribute.id, numberValue: 2 },
      }),
    ).resolves.toBeTruthy();
  });

  it('refuses a made-up listing or attribute, and protects both from deletion', async () => {
    const { listing, attribute } = await listingWithAttribute();
    const unknown = '0190aaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';

    await expect(
      prisma.listingAttribute.create({
        data: { listingId: unknown, attributeId: attribute.id, numberValue: 1 },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.listingAttribute.create({
        data: { listingId: listing.id, attributeId: unknown, numberValue: 1 },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await prisma.listingAttribute.create({
      data: { listingId: listing.id, attributeId: attribute.id, numberValue: 1 },
    });
    await expect(prisma.listing.delete({ where: { id: listing.id } })).rejects.toThrow();
    await expect(
      prisma.commodityAttribute.delete({ where: { id: attribute.id } }),
    ).rejects.toThrow();
  });

  it('keeps four decimals of a number value exactly', async () => {
    const { listing, attribute } = await listingWithAttribute();

    await prisma.listingAttribute.create({
      data: { listingId: listing.id, attributeId: attribute.id, numberValue: '0.1235' },
    });

    const saved = await prisma.listingAttribute.findFirstOrThrow({
      where: { listingId: listing.id },
    });
    expect(saved.numberValue?.toString()).toBe('0.1235');
  });
});

describe('listing events', () => {
  it('saves a first event (no old status) and a change, and reads them in order', async () => {
    const listing = await createTestListing();
    const user = await createTestUser();

    await prisma.listingEvent.create({
      data: { listingId: listing.id, toStatus: 'DRAFT', changedById: user.id },
    });
    await prisma.listingEvent.create({
      data: {
        listingId: listing.id,
        fromStatus: 'DRAFT',
        toStatus: 'ACTIVE',
        changedById: user.id,
      },
    });

    const events = await prisma.listingEvent.findMany({
      where: { listingId: listing.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((e) => [e.fromStatus, e.toStatus])).toEqual([
      [null, 'DRAFT'],
      ['DRAFT', 'ACTIVE'],
    ]);
  });

  it('refuses a made-up listing or person, and protects both from deletion', async () => {
    const listing = await createTestListing();
    const user = await createTestUser();
    const unknown = '0190aaaa-aaaa-7aaa-8aaa-aaaaaaaaaaaa';

    await expect(
      prisma.listingEvent.create({
        data: { listingId: unknown, toStatus: 'DRAFT', changedById: user.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.listingEvent.create({
        data: { listingId: listing.id, toStatus: 'DRAFT', changedById: unknown },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });

    await prisma.listingEvent.create({
      data: { listingId: listing.id, toStatus: 'DRAFT', changedById: user.id },
    });
    await expect(prisma.listing.delete({ where: { id: listing.id } })).rejects.toThrow();
    await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toThrow();
  });

  it('is emptied by resetDatabase together with the other tables', async () => {
    const listing = await createTestListing();
    await prisma.listingEvent.create({
      data: { listingId: listing.id, toStatus: 'DRAFT', changedById: (await createTestUser()).id },
    });

    const { resetDatabase } = await import('./helpers/db');
    await resetDatabase();

    expect(await prisma.listing.count()).toBe(0);
    expect(await prisma.listingAttribute.count()).toBe(0);
    expect(await prisma.listingEvent.count()).toBe(0);
  });
});
