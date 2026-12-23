import { prisma } from '../../config/prisma';
import type { FeedbackCategory, FeedbackStatus } from '../../generated/prisma/client';

// The only file of the feedback module that talks to the database.

const withUser = { user: { select: { id: true, name: true, phone: true } } } as const;

export function createFeedback(data: {
  userId: string;
  category: FeedbackCategory;
  message: string;
  page: string | null;
  userAgent: string | null;
}) {
  return prisma.feedback.create({ data });
}

export async function findFeedbackPage(options: {
  status?: FeedbackStatus;
  skip: number;
  take: number;
}) {
  const where = options.status ? { status: options.status } : {};
  const [items, total] = await prisma.$transaction([
    prisma.feedback.findMany({
      where,
      include: withUser,
      // Newest first. The id makes the order the same every time, so pages never overlap.
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: options.skip,
      take: options.take,
    }),
    prisma.feedback.count({ where }),
  ]);
  return { items, total };
}

export function updateFeedbackStatus(id: string, status: FeedbackStatus) {
  return prisma.feedback.update({ where: { id }, data: { status }, include: withUser });
}
