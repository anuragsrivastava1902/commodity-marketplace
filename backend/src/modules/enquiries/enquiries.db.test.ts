import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing, createTestRequirement } from '../../../tests/helpers/factories';
import { makeMilk, person } from '../../../tests/helpers/listings';

async function setup() {
  const { commodity } = await makeMilk();
  const seller = await person();
  const buyer = await person(false);
  const listing = await createTestListing({
    organisationId: seller.organisation!.id,
    commodityId: commodity.id,
    status: 'ACTIVE',
    publishedAt: new Date(),
  });
  const requirement = await createTestRequirement({
    organisationId: seller.organisation!.id,
    commodityId: commodity.id,
  });
  const base = {
    senderUserId: buyer.user.id,
    receiverOrganisationId: seller.organisation!.id,
    quantity: 5,
    snapshot: {},
  };
  return { buyer, seller, listing, requirement, base };
}

describe('the database rules of enquiries', () => {
  it('accepts one supply source and one requirement source', async () => {
    const { listing, requirement, base } = await setup();

    await prisma.enquiry.create({ data: { ...base, sourceType: 'SUPPLY', listingId: listing.id } });
    await prisma.enquiry.create({
      data: { ...base, sourceType: 'REQUIREMENT', requirementId: requirement.id },
    });

    expect(await prisma.enquiry.count()).toBe(2);
  });

  it('refuses no source, two sources and a source that does not match the type', async () => {
    const { listing, requirement, base } = await setup();

    await expect(
      prisma.enquiry.create({ data: { ...base, sourceType: 'SUPPLY' } }),
    ).rejects.toThrow();
    await expect(
      prisma.enquiry.create({
        data: {
          ...base,
          sourceType: 'SUPPLY',
          listingId: listing.id,
          requirementId: requirement.id,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.enquiry.create({
        data: { ...base, sourceType: 'REQUIREMENT', listingId: listing.id },
      }),
    ).rejects.toThrow();
    expect(await prisma.enquiry.count()).toBe(0);
  });

  it('accepts an empty quantity (the person did not say how much)', async () => {
    const { listing, base } = await setup();

    await prisma.enquiry.create({
      data: { ...base, quantity: null, sourceType: 'SUPPLY', listingId: listing.id },
    });

    expect(await prisma.enquiry.count()).toBe(1);
  });

  it('refuses a quantity of 0 or less', async () => {
    const { listing, base } = await setup();

    await expect(
      prisma.enquiry.create({
        data: { ...base, quantity: 0, sourceType: 'SUPPLY', listingId: listing.id },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.enquiry.create({
        data: { ...base, quantity: -1, sourceType: 'SUPPLY', listingId: listing.id },
      }),
    ).rejects.toThrow();
  });

  it('lets only one enquiry hold the same pending key, also when inserted at the same time', async () => {
    const { listing, base } = await setup();
    const data = {
      ...base,
      sourceType: 'SUPPLY' as const,
      listingId: listing.id,
      pendingKey: 'same-key',
    };

    const results = await Promise.allSettled([
      prisma.enquiry.create({ data }),
      prisma.enquiry.create({ data }),
      prisma.enquiry.create({ data }),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.enquiry.count()).toBe(1);
  });

  it('allows many enquiries with an empty pending key (after Responded or Closed)', async () => {
    const { listing, base } = await setup();
    const data = { ...base, sourceType: 'SUPPLY' as const, listingId: listing.id };

    await prisma.enquiry.create({ data: { ...data, status: 'CLOSED' } });
    await prisma.enquiry.create({ data: { ...data, status: 'RESPONDED' } });
    await prisma.enquiry.create({ data });

    expect(await prisma.enquiry.count()).toBe(3);
  });

  it('keeps an enquiry when the listing is only changed (nothing is deleted), and refuses to delete a listing that has one', async () => {
    const { listing, base } = await setup();
    await prisma.enquiry.create({ data: { ...base, sourceType: 'SUPPLY', listingId: listing.id } });

    await expect(prisma.listing.delete({ where: { id: listing.id } })).rejects.toThrow();
    expect(await prisma.enquiry.count()).toBe(1);
  });
});
