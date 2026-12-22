import { prisma } from '../../config/prisma';
import { Prisma } from '../../generated/prisma/client';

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
  organisation: true,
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

// The villages inside a place (a state, district, block or village; a village is inside itself)
// that have at least one listing, in ONE query. Only villages with listings are returned, so the
// answer stays small even for a whole state.
export async function findListingVillagesInside(placeId: string) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE inside AS (
      SELECT id, 0 AS depth FROM locations WHERE id = ${placeId}::uuid
      UNION ALL
      SELECT l.id, i.depth + 1 FROM locations l JOIN inside i ON l."parentId" = i.id
      WHERE i.depth < 10
    )
    SELECT DISTINCT li."locationId" AS id FROM listings li JOIN inside ON inside.id = li."locationId"
  `;
  return rows.map((row) => row.id);
}

// When each of these listings had its last status change, for the WHOLE page in ONE query.
export async function findLastChanges(ids: string[]) {
  if (ids.length === 0) return new Map<string, Date>();
  const rows = await prisma.listingEvent.groupBy({
    by: ['listingId'],
    where: { listingId: { in: ids } },
    _max: { createdAt: true },
  });
  return new Map(rows.flatMap((r) => (r._max.createdAt ? [[r.listingId, r._max.createdAt]] : [])));
}

// The ids of one page of CLOSED listings of a business, the most recently closed first (the
// time of the last status change). One query. The listings themselves are read afterwards.
export async function findClosedIds(
  organisationId: string,
  closed: readonly string[],
  commodityId: string | undefined,
  skip: number,
  take: number,
) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT l.id FROM listings l
    WHERE l."organisationId" = ${organisationId}::uuid
      AND l.status::text = ANY(${[...closed]})
      ${commodityId ? Prisma.sql`AND l."commodityId" = ${commodityId}::uuid` : Prisma.empty}
    ORDER BY (SELECT max(e."createdAt") FROM listing_events e WHERE e."listingId" = l.id) DESC NULLS LAST,
             l.id DESC
    LIMIT ${take} OFFSET ${skip}
  `;
  return rows.map((row) => row.id);
}

type Order = Prisma.ListingOrderByWithRelationInput[];

// Newest first. The id makes the order stable when two listings have the same time.
export const NEWEST_CREATED: Order = [{ createdAt: 'desc' }, { id: 'desc' }];
export const NEWEST_PUBLISHED: Order = [
  { publishedAt: { sort: 'desc', nulls: 'last' } },
  { id: 'desc' },
];

export async function findPage(
  where: Prisma.ListingWhereInput,
  skip: number,
  take: number,
  orderBy: Order = NEWEST_CREATED,
) {
  const [items, total] = await Promise.all([
    prisma.listing.findMany({
      where,
      include: withDetails,
      orderBy,
      skip,
      take,
    }),
    prisma.listing.count({ where }),
  ]);
  return { items, total };
}
