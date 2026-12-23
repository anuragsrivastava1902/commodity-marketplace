import { NotFoundError } from '../../utils/errors';
import { buildMeta, getPagination } from '../../utils/pagination';
import { toAdminFeedback } from './feedback.mapper';
import * as repository from './feedback.repository';
import type { CreateFeedbackBody, ListFeedbackQuery } from './feedback.schema';
import type { FeedbackStatus } from '../../generated/prisma/client';

const USER_AGENT_MAX = 300;

export async function createFeedback(
  userId: string,
  input: CreateFeedbackBody,
  userAgent: string | undefined,
) {
  const row = await repository.createFeedback({
    userId,
    category: input.category,
    message: input.message,
    page: input.page || null,
    // The browser text can be long. Cut it, so nobody can fill the table with a huge header.
    userAgent: userAgent ? userAgent.slice(0, USER_AGENT_MAX) : null,
  });
  return { id: row.id };
}

export async function listFeedback({ page, pageSize, status }: ListFeedbackQuery) {
  const { skip, take } = getPagination({ page, pageSize });
  const { items, total } = await repository.findFeedbackPage({ status, skip, take });
  return { feedback: items.map(toAdminFeedback), meta: buildMeta({ page, pageSize }, total) };
}

export async function setStatus(id: string, status: FeedbackStatus) {
  try {
    return toAdminFeedback(await repository.updateFeedbackStatus(id, status));
  } catch (error) {
    // Prisma code P2025: no such row.
    if (typeof error === 'object' && error && 'code' in error && error.code === 'P2025') {
      throw new NotFoundError('Feedback not found');
    }
    throw error;
  }
}
