import { prisma } from '../../config/prisma';
import type { EnquiryStatus, Prisma } from '../../generated/prisma/client';

// The only file of the enquiries module that talks to the database.

const withParties = {
  senderUser: { select: { id: true, name: true, phone: true } },
  senderOrganisation: { select: { id: true, name: true, phone: true } },
  receiverOrganisation: { select: { id: true, name: true, phone: true } },
  listing: { include: { organisation: true, commodity: true } },
  requirement: { include: { organisation: true, commodity: true } },
} satisfies Prisma.EnquiryInclude;

export function createEnquiry(data: Prisma.EnquiryUncheckedCreateInput) {
  return prisma.enquiry.create({ data, include: withParties });
}

export function findEnquiry(id: string) {
  return prisma.enquiry.findUnique({ where: { id }, include: withParties });
}

export function findPendingByKey(pendingKey: string) {
  return prisma.enquiry.findUnique({ where: { pendingKey }, select: { id: true } });
}

export async function findEnquiryPage(options: {
  where: Prisma.EnquiryWhereInput;
  skip: number;
  take: number;
}) {
  const [items, total] = await prisma.$transaction([
    prisma.enquiry.findMany({
      where: options.where,
      include: withParties,
      // Newest first. The id makes the order the same every time, so pages never overlap.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: options.skip,
      take: options.take,
    }),
    prisma.enquiry.count({ where: options.where }),
  ]);
  return { items, total };
}

// Both changes are ONE update that also checks the status, so two people at the same moment
// cannot both win (the second one changes 0 rows).
export async function setResponded(id: string, response: string, now: Date) {
  const { count } = await prisma.enquiry.updateMany({
    where: { id, status: 'PENDING' },
    data: { status: 'RESPONDED', response, respondedAt: now, pendingKey: null },
  });
  return count === 1;
}

export async function setClosed(id: string, userId: string, now: Date) {
  const { count } = await prisma.enquiry.updateMany({
    where: { id, status: { in: ['PENDING', 'RESPONDED'] satisfies EnquiryStatus[] } },
    data: { status: 'CLOSED', closedAt: now, closedByUserId: userId, pendingKey: null },
  });
  return count === 1;
}

export function countPendingReceived(organisationId: string) {
  return prisma.enquiry.count({
    where: { receiverOrganisationId: organisationId, status: 'PENDING' },
  });
}
