import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';
import { OPEN_GROUP } from './requirementStatus';

export type Tx = Prisma.TransactionClient;

// Everything the answer needs, in one read.
export const withDetails = {
  commodity: { include: { unit: true } },
  organisation: true,
  attributes: { include: { attribute: true } },
} satisfies Prisma.BuyRequirementInclude;

export function findRequirement(id: string, client: Tx | typeof prisma = prisma) {
  return client.buyRequirement.findUnique({ where: { id }, include: withDetails });
}

// Locks ONE requirement row until the end of the transaction (two changes take turns).
export async function lockRequirement(tx: Tx, id: string) {
  await tx.$executeRaw`SELECT id FROM buy_requirements WHERE id = ${id}::uuid FOR UPDATE`;
}

// How many Active or Paused requirements a business has (the limit is 20).
export function countOpen(tx: Tx, organisationId: string) {
  return tx.buyRequirement.count({
    where: { organisationId, status: { in: [...OPEN_GROUP] } },
  });
}

const NEWEST_POSTED: Prisma.BuyRequirementOrderByWithRelationInput[] = [
  { postedAt: 'desc' },
  { id: 'desc' },
];

export async function findPage(
  where: Prisma.BuyRequirementWhereInput,
  skip: number,
  take: number,
  orderBy = NEWEST_POSTED,
) {
  const [items, total] = await Promise.all([
    prisma.buyRequirement.findMany({ where, include: withDetails, orderBy, skip, take }),
    prisma.buyRequirement.count({ where }),
  ]);
  return { items, total };
}

// The places of requirements that match a place a seller chose, in ONE query. They match when the
// requirement's place is INSIDE the chosen place, or the chosen place is INSIDE the requirement's
// place (itself, its district, its state...). Only places that have a requirement are returned,
// so the answer stays small even for a whole state.
export async function findMatchingPlaces(placeId: string) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE inside AS (
      SELECT id, 0 AS depth FROM locations WHERE id = ${placeId}::uuid
      UNION ALL
      SELECT l.id, i.depth + 1 FROM locations l JOIN inside i ON l."parentId" = i.id
      WHERE i.depth < 10
    ),
    above AS (
      SELECT id, "parentId", 0 AS depth FROM locations WHERE id = ${placeId}::uuid
      UNION ALL
      SELECT l.id, l."parentId", a.depth + 1 FROM locations l JOIN above a ON l.id = a."parentId"
      WHERE a.depth < 10
    )
    SELECT DISTINCT r."locationId" AS id FROM buy_requirements r
    WHERE r."locationId" IN (SELECT id FROM inside) OR r."locationId" IN (SELECT id FROM above)
  `;
  return rows.map((row) => row.id);
}

export async function findEvents(requirementId: string) {
  return prisma.buyRequirementEvent.findMany({
    where: { requirementId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    include: { changedBy: { select: { id: true, name: true } } },
  });
}
