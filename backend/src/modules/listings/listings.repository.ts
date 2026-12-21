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
