import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';

// The most rows one answer can have (a safety cut; there are only a few commodities).
const MAX_ROWS = 1000;

// The only file of the commodities module that talks to the database.
export function findUnits(includeInactive: boolean) {
  return prisma.unit.findMany({
    where: includeInactive ? {} : { isActive: true },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: MAX_ROWS,
  });
}

// A commodity always comes with its unit and its attributes, read together (no query per
// commodity). Switched-off attributes are left out unless `includeInactive` is true.
const withDetails = (includeInactive: boolean) =>
  ({
    unit: true as const,
    attributes: {
      where: includeInactive ? {} : { isActive: true },
      orderBy: [
        { sortOrder: 'asc' },
        { name: 'asc' },
        { id: 'asc' },
      ] satisfies Prisma.CommodityAttributeOrderByWithRelationInput[],
    },
  }) satisfies Prisma.CommodityInclude;

export function findCommodities(includeInactive: boolean) {
  return prisma.commodity.findMany({
    where: includeInactive ? {} : { isActive: true },
    include: withDetails(includeInactive),
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: MAX_ROWS,
  });
}

export function findCommodityById(id: string, includeInactive: boolean) {
  return prisma.commodity.findUnique({ where: { id }, include: withDetails(includeInactive) });
}
