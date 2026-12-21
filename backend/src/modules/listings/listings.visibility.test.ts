import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  createTestCommodity,
  createTestListing,
  createTestOrganisation,
} from '../../../tests/helpers/factories';
import { isOpenForSale, openForSaleWhere } from './listings.visibility';

const STATUSES = [
  'DRAFT',
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'SOLD',
  'EXPIRED',
  'CANCELLED',
] as const;
const OPEN = new Set<string>(['ACTIVE', 'PARTIALLY_FULFILLED']);

describe('isOpenForSale', () => {
  it('is true only for Active or Partly sold, with the business ON and the commodity ON', () => {
    for (const status of STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          const result = isOpenForSale({
            status,
            organisation: { isActive: orgOn },
            commodity: { isActive: commodityOn },
          });
          expect(result, `${status} org:${orgOn} commodity:${commodityOn}`).toBe(
            OPEN.has(status) && orgOn && commodityOn,
          );
        }
      }
    }
  });

  it('gives the same answer as the database filter for all 24 combinations', async () => {
    const expectedOpen: string[] = [];
    for (const status of STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          const { organisation } = await createTestOrganisation({ isActive: orgOn });
          const commodity = await createTestCommodity({ isActive: commodityOn });
          const listing = await createTestListing({
            organisationId: organisation.id,
            commodityId: commodity.id,
            status,
            publishedAt: new Date(),
          });
          if (OPEN.has(status) && orgOn && commodityOn) expectedOpen.push(listing.id);
        }
      }
    }

    const found = await prisma.listing.findMany({ where: openForSaleWhere, select: { id: true } });

    expect(found.map((l) => l.id).sort()).toEqual(expectedOpen.sort());
    // Two open statuses, with the business ON and the commodity ON.
    expect(expectedOpen).toHaveLength(2);
  });
});
