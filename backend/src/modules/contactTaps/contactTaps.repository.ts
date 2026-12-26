import { prisma } from '../../config/prisma';
import type { ContactTapSource, Prisma } from '../../generated/prisma/client';

type Tx = Prisma.TransactionClient;

// The only file of the contact taps module that talks to the database.

export const sourceField = {
  LISTING: 'listingId',
  REQUIREMENT: 'requirementId',
  SELLER: 'organisationId',
} as const;

export function whereSource(type: ContactTapSource, id: string) {
  return { sourceType: type, [sourceField[type]]: id } as Prisma.ContactTapWhereInput;
}

export function findListing(id: string) {
  return prisma.listing.findUnique({
    where: { id },
    include: { organisation: true, commodity: true },
  });
}

export function findRequirement(id: string) {
  return prisma.buyRequirement.findUnique({
    where: { id },
    include: { organisation: true, commodity: true },
  });
}

export function findOrganisation(id: string) {
  return prisma.organisation.findUnique({ where: { id } });
}

// Counts one tap, unless the same person tapped the same source since `since`.
// Two taps at the same moment take turns (an advisory lock on person + source), so only one is saved.
export function saveTapOnce(
  userId: string,
  type: ContactTapSource,
  id: string,
  since: Date,
): Promise<boolean> {
  return prisma.$transaction(async (tx: Tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`tap:${userId}:${type}:${id}`}))`;
    const recent = await tx.contactTap.findFirst({
      where: { userId, ...whereSource(type, id), createdAt: { gte: since } },
      select: { id: true },
    });
    if (recent) return false;
    await tx.contactTap.create({
      data: { userId, sourceType: type, [sourceField[type]]: id },
    });
    return true;
  });
}

export function countTaps(type: ContactTapSource, id: string) {
  return prisma.contactTap.count({ where: whereSource(type, id) });
}

export async function findTapsPage(options: {
  type?: ContactTapSource;
  from?: Date;
  to?: Date;
  skip: number;
  take: number;
}) {
  const where: Prisma.ContactTapWhereInput = {
    ...(options.type ? { sourceType: options.type } : {}),
    ...(options.from || options.to
      ? {
          createdAt: {
            ...(options.from ? { gte: options.from } : {}),
            ...(options.to ? { lt: options.to } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await prisma.$transaction([
    prisma.contactTap.findMany({
      where,
      include: {
        user: { select: { id: true, name: true, phone: true } },
        listing: { include: { commodity: true, organisation: true } },
        requirement: { include: { commodity: true, organisation: true } },
        organisation: true,
      },
      // Newest first. The id makes the order the same every time, so pages never overlap.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: options.skip,
      take: options.take,
    }),
    prisma.contactTap.count({ where }),
  ]);
  return { items, total };
}
