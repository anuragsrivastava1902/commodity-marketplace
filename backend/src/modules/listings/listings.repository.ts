import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';

export type Tx = Prisma.TransactionClient;

// A person's first listing may create their business. Two requests from the same person at the
// same moment must not both create one, so they wait for each other (released at the end of
// the transaction).
export async function lockPerson(tx: Tx, userId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`listings-person:${userId}`}))`;
}

// Locks ONE listing row until the end of the transaction. Two changes of the same listing
// (an edit, a publish, a cancel) take turns: the second one reads the status the first left.
export async function lockListing(tx: Tx, id: string) {
  await tx.$executeRaw`SELECT id FROM listings WHERE id = ${id}::uuid FOR UPDATE`;
}

// Everything the answer needs, in one read.
export const withDetails = {
  commodity: { include: { unit: true } },
  attributes: { include: { attribute: true } },
} satisfies Prisma.ListingInclude;

export function findListing(id: string, client: Tx | typeof prisma = prisma) {
  return client.listing.findUnique({ where: { id }, include: withDetails });
}

// The attributes of a commodity that are switched on, in the order of the form.
export function findActiveAttributes(tx: Tx, commodityId: string) {
  return tx.commodityAttribute.findMany({
    where: { commodityId, isActive: true },
    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
  });
}

export interface PathRow {
  startId: string;
  id: string;
  name: string;
  nameHi: string | null;
  type: 'STATE' | 'DISTRICT' | 'BLOCK' | 'VILLAGE';
}

// The place path (state down to the village) of MANY villages in ONE recursive query, so a page of
// listings does not ask the database once per listing. Returns a map: village id -> path.
export async function findPaths(ids: string[]) {
  const paths = new Map<string, PathRow[]>();
  if (ids.length === 0) return paths;
  const rows = await prisma.$queryRaw<PathRow[]>`
    WITH RECURSIVE chain AS (
      SELECT id AS "startId", id, name, "nameHi", type, "parentId", 0 AS depth
      FROM locations WHERE id = ANY(${ids}::uuid[])
      UNION ALL
      SELECT c."startId", l.id, l.name, l."nameHi", l.type, l."parentId", c.depth + 1
      FROM locations l JOIN chain c ON l.id = c."parentId"
      WHERE c.depth < 10
    )
    SELECT "startId", id, name, "nameHi", type FROM chain ORDER BY "startId", depth DESC
  `;
  for (const row of rows) {
    const list = paths.get(row.startId) ?? [];
    list.push(row);
    paths.set(row.startId, list);
  }
  return paths;
}

export async function findPage(where: Prisma.ListingWhereInput, skip: number, take: number) {
  const [items, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      include: withDetails,
      // Newest first. The id makes the order stable when two listings have the same time.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
    prisma.listing.count({ where }),
  ]);
  return { items, total };
}
