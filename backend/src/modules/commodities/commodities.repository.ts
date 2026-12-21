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

export type Tx = Prisma.TransactionClient;

// Makes other requests with the SAME lock name wait until this transaction ends. Without it, two
// admins could both pass the "is the name free?" check and both save it (the database rule does
// not see letter case). The lock is released at the end of the transaction.
export async function lock(tx: Tx, name: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`commodities:${name}`}))`;
}

// Locks one unit row so that "switch a unit off" and "give a commodity this unit" cannot both
// pass their checks at the same moment. `share` is for the one who only needs the unit to stay
// as it is; the other one takes the exclusive lock.
export async function lockUnitRow(tx: Tx, id: string, mode: 'share' | 'exclusive') {
  const rows =
    mode === 'share'
      ? await tx.$queryRaw<{ id: string }[]>`SELECT id FROM units WHERE id = ${id}::uuid FOR SHARE`
      : await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM units WHERE id = ${id}::uuid FOR UPDATE`;
  return rows.length > 0;
}

// Is there another unit with this name or symbol (letter case ignored)?
export async function unitFieldExists(
  tx: Tx,
  field: 'name' | 'symbol',
  value: string,
  exceptId?: string,
) {
  const found = await tx.unit.findFirst({
    where: {
      [field]: { equals: value, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return found !== null;
}

export async function commodityFieldExists(
  tx: Tx,
  field: 'name' | 'code',
  value: string,
  exceptId?: string,
) {
  const found = await tx.commodity.findFirst({
    where: {
      [field]: field === 'code' ? value : { equals: value, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return found !== null;
}

// Locks ONE commodity row until the end of the transaction. A listing that is being saved holds a
// "key share" lock on its commodity row (the database takes it for the link), and this lock waits
// for it. So "change the unit" and "save a listing of this commodity" cannot slip past each other.
export async function lockCommodityRow(tx: Tx, id: string) {
  await tx.$executeRaw`SELECT id FROM commodities WHERE id = ${id}::uuid FOR UPDATE`;
}
