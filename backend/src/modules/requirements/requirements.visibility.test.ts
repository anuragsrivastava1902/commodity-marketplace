import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  createTestCommodity,
  createTestOrganisation,
  createTestRequirement,
} from '../../../tests/helpers/factories';
import { todayInIndia } from '../../utils/today';
import { isOpenForDemand, openForDemandWhere } from './requirements.visibility';
import { REQUIREMENT_STATUSES } from './requirementStatus';

const TODAY = '2026-06-15';
const DATES = {
  past: { date: new Date('2026-06-14T00:00:00.000Z'), open: false },
  today: { date: new Date('2026-06-15T00:00:00.000Z'), open: true },
  future: { date: new Date('2026-06-16T00:00:00.000Z'), open: true },
} as const;

describe('isOpenForDemand', () => {
  it('is true only for Active, business ON, commodity ON, and the date not passed', () => {
    for (const status of REQUIREMENT_STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          for (const [name, { date, open }] of Object.entries(DATES)) {
            const result = isOpenForDemand(
              {
                status,
                validUntil: date,
                organisation: { isActive: orgOn },
                commodity: { isActive: commodityOn },
              },
              TODAY,
            );
            expect(result, `${status} org:${orgOn} commodity:${commodityOn} date:${name}`).toBe(
              status === 'ACTIVE' && orgOn && commodityOn && open,
            );
          }
        }
      }
    }
  });

  it('gives the same answer as the database filter for all 48 combinations', async () => {
    const expectedOpen: string[] = [];
    for (const status of REQUIREMENT_STATUSES) {
      for (const orgOn of [true, false]) {
        for (const commodityOn of [true, false]) {
          for (const { date, open } of Object.values(DATES)) {
            const { organisation } = await createTestOrganisation({ isActive: orgOn });
            const commodity = await createTestCommodity({ isActive: commodityOn });
            const requirement = await createTestRequirement({
              organisationId: organisation.id,
              commodityId: commodity.id,
              status,
              validUntil: date,
            });
            if (status === 'ACTIVE' && orgOn && commodityOn && open) {
              expectedOpen.push(requirement.id);
            }
          }
        }
      }
    }

    const found = await prisma.buyRequirement.findMany({
      where: openForDemandWhere(TODAY),
      select: { id: true },
    });

    expect(found.map((r) => r.id).sort()).toEqual(expectedOpen.sort());
    expect(expectedOpen).toHaveLength(2);
  });

  it('is open at 23:59 India time and hidden at 00:00 (the default today is India time)', () => {
    const requirement = {
      status: 'ACTIVE',
      validUntil: new Date('2026-12-24T00:00:00.000Z'),
      organisation: { isActive: true },
      commodity: { isActive: true },
    };
    expect(isOpenForDemand(requirement, todayInIndia(new Date('2026-12-24T18:29:00.000Z')))).toBe(
      true,
    );
    expect(isOpenForDemand(requirement, todayInIndia(new Date('2026-12-24T18:30:00.000Z')))).toBe(
      false,
    );
  });
});

describe('the check rules of the tables', () => {
  it('refuse a bad row', async () => {
    const { organisation } = await createTestOrganisation();
    const commodity = await createTestCommodity();
    const base = {
      organisationId: organisation.id,
      commodityId: commodity.id,
      locationId: organisation.locationId,
      frequency: 'DAILY' as const,
      validUntil: new Date('2027-01-01T00:00:00.000Z'),
    };

    await expect(
      prisma.buyRequirement.create({ data: { ...base, quantity: 0 } }),
    ).rejects.toThrow();
    await expect(
      prisma.buyRequirement.create({ data: { ...base, quantity: 5, expectedPricePerUnit: 0 } }),
    ).rejects.toThrow();
    const ok = await prisma.buyRequirement.create({ data: { ...base, quantity: 5 } });
    const attribute = await prisma.commodityAttribute.create({
      data: { commodityId: commodity.id, key: 'fat', name: 'Fat', type: 'NUMBER' },
    });
    const bad = [
      { minValue: null, maxValue: null, acceptedChoices: [] }, // nothing at all
      { minValue: 7, maxValue: 3, acceptedChoices: [] }, // min above max
      { minValue: 3, maxValue: null, acceptedChoices: ['x'] }, // number and choice together
      { minValue: null, maxValue: null, acceptedChoices: [] },
    ];
    for (const data of bad) {
      await expect(
        prisma.buyRequirementAttribute.create({
          data: { requirementId: ok.id, attributeId: attribute.id, ...data },
        }),
      ).rejects.toThrow();
    }
    await prisma.buyRequirementAttribute.create({
      data: { requirementId: ok.id, attributeId: attribute.id, minValue: 6.5, acceptedChoices: [] },
    });
  });
});
