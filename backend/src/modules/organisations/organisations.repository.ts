import { prisma } from '../../config/prisma';
import type { Prisma } from '../../generated/prisma/client';

export type Tx = Prisma.TransactionClient;

// Makes other requests for the SAME place wait until this transaction ends. Without it, two
// people could both pass the "is the name free?" check and both save the name (the database
// rule does not see letter case). The lock is released at the end of the transaction.
export async function lockPlace(tx: Tx, locationId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`organisations:${locationId}`}))`;
}

// Is there another business with this name (letter case ignored) at the same place?
export async function nameExistsAtPlace(
  tx: Tx,
  locationId: string,
  name: string,
  exceptId?: string,
) {
  const found = await tx.organisation.findFirst({
    where: {
      locationId,
      name: { equals: name, mode: 'insensitive' },
      ...(exceptId ? { id: { not: exceptId } } : {}),
    },
    select: { id: true },
  });
  return found !== null;
}

// The business of a person, with their role in it (or null).
export function findMembershipOfUser(userId: string, client: Tx | typeof prisma = prisma) {
  return client.organisationMember.findUnique({
    where: { userId },
    include: { organisation: true },
  });
}
