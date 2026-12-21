import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';

// The most places one answer can have. A block has a few hundred gram panchayats at most.
export const MAX_CHILDREN = 1000;

// The only file of the locations module that talks to the database.
export function findLocationById(id: string) {
  return prisma.location.findUnique({ where: { id } });
}

// The children of a place (or the states when `parentId` is null). The database sorts and cuts
// at MAX_CHILDREN, so the cut is always the same one.
export function findChildren(parentId: string | null, includeInactive: boolean) {
  return prisma.location.findMany({
    where: {
      ...(parentId === null ? { type: 'STATE' as const, parentId: null } : { parentId }),
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: [{ name: 'asc' }, { id: 'asc' }],
    take: MAX_CHILDREN,
  });
}

interface PathRow {
  id: string;
  name: string;
  nameHi: string | null;
  type: 'STATE' | 'DISTRICT' | 'BLOCK' | 'VILLAGE';
}

// The place and all its parents, from the state down to the place. ONE recursive query.
// (`depth < 10` only protects against a broken loop in the data. The levels are 4.)
export function findPath(id: string) {
  return prisma.$queryRaw<PathRow[]>`
    WITH RECURSIVE chain AS (
      SELECT id, name, "nameHi", type, "parentId", 0 AS depth
      FROM locations WHERE id = ${id}::uuid
      UNION ALL
      SELECT l.id, l.name, l."nameHi", l.type, l."parentId", c.depth + 1
      FROM locations l JOIN chain c ON l.id = c."parentId"
      WHERE c.depth < 10
    )
    SELECT id, name, "nameHi", type FROM chain ORDER BY depth DESC
  `;
}

// The ids of everything under a place (children, grandchildren, ...). NOT the place itself.
// Places that are switched off are included: "everything inside" means everything.
// ONE recursive query, not a loop of queries. Step 2.1 uses it to filter by a district.
export async function getDescendantIds(id: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE sub AS (
      SELECT id, 1 AS depth FROM locations WHERE "parentId" = ${id}::uuid
      UNION ALL
      SELECT l.id, s.depth + 1
      FROM locations l JOIN sub s ON l."parentId" = s.id
      WHERE s.depth < 10
    )
    SELECT id FROM sub
  `;
  return rows.map((row) => row.id);
}

// ---------- Writing (used by the admin endpoints) ----------

export type Tx = Prisma.TransactionClient;

// Makes other admins who change places under the SAME parent wait until this transaction ends.
// Without it, two admins could both pass the "is the name free?" check and both save the name
// (the database cannot stop that for states, and not for names that differ only by letter case).
// The lock is released automatically at the end of the transaction.
export async function lockSiblings(tx: Tx, parentId: string | null) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`locations:${parentId ?? 'root'}`}))`;
}

// Is there another place with this name (letter case ignored) under the same parent?
export async function nameExistsUnderParent(
  tx: Tx,
  parentId: string | null,
  name: string,
  exceptId?: string,
) {
  const found = await tx.location.findFirst({
    where: {
      parentId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return found !== null;
}
