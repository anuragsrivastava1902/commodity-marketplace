import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  createTestCommodity,
  createTestListing,
  createTestOrganisation,
} from '../../../tests/helpers/factories';
import { todayInIndia } from '../../utils/today';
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

const TODAY = '2026-06-15';
// No date, a date before today, today, and a later day.
const DATES = {
  none: { date: null, open: true },
  past: { date: new Date('2026-06-14T00:00:00.000Z'), open: false },
  today: { date: new Date('2026-06-15T00:00:00.000Z'), open: true },
  future: { date: new Date('2026-06-16T00:00:00.000Z'), open: true },
} as const;

describe('isOpenForSale', () => {
  it('is true only for Active or Partly sold, business ON, commodity ON, and the date not passed', () => {
    for (const status of STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          for (const [name, { date, open }] of Object.entries(DATES)) {
            const result = isOpenForSale(
              {
                status,
                availableUntil: date,
                organisation: { isActive: orgOn },
                commodity: { isActive: commodityOn },
              },
              TODAY,
            );
            expect(result, `${status} org:${orgOn} commodity:${commodityOn} date:${name}`).toBe(
              OPEN.has(status) && orgOn && commodityOn && open,
            );
          }
        }
      }
    }
  });

  it('gives the same answer as the database filter for all 96 combinations', async () => {
    const expectedOpen: string[] = [];
    for (const status of STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          for (const { date, open } of Object.values(DATES)) {
            const { organisation } = await createTestOrganisation({ isActive: orgOn });
            const commodity = await createTestCommodity({ isActive: commodityOn });
            const listing = await createTestListing({
              organisationId: organisation.id,
              commodityId: commodity.id,
              status,
              publishedAt: new Date(),
              availableUntil: date,
            });
            if (OPEN.has(status) && orgOn && commodityOn && open) expectedOpen.push(listing.id);
          }
        }
      }
    }

    const found = await prisma.listing.findMany({
      where: openForSaleWhere(TODAY),
      select: { id: true },
    });

    expect(found.map((l) => l.id).sort()).toEqual(expectedOpen.sort());
    // Two open statuses x three dates that are still fine, business ON and commodity ON.
    expect(expectedOpen).toHaveLength(6);
  });

  it('uses today in India by default: the same listing is open at 23:59 and hidden at 00:00 IST', () => {
    const listing = {
      status: 'ACTIVE',
      availableUntil: new Date('2026-12-24T00:00:00.000Z'),
      organisation: { isActive: true },
      commodity: { isActive: true },
    };
    expect(isOpenForSale(listing, todayInIndia(new Date('2026-12-24T18:29:00.000Z')))).toBe(true);
    expect(isOpenForSale(listing, todayInIndia(new Date('2026-12-24T18:30:00.000Z')))).toBe(false);
  });
});
