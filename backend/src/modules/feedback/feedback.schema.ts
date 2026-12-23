import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const FEEDBACK_CATEGORIES = ['PROBLEM', 'IDEA', 'OTHER'] as const;
export const FEEDBACK_STATUSES = ['NEW', 'SEEN', 'DONE'] as const;

export const MESSAGE_MAX = 1000;
export const PAGE_MAX = 200;

export const feedbackParamsSchema = z.object({ id: idSchema });

export const createFeedbackBodySchema = z
  .object({
    category: z
      .enum(FEEDBACK_CATEGORIES, {
        error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID'),
      })
      .openapi({ example: 'PROBLEM', description: 'Problem, Idea or Other.' }),
    message: z
      .string({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
      .trim()
      .min(1, 'REQUIRED')
      .max(MESSAGE_MAX, 'TOO_LONG')
      .openapi({ example: 'The price box is hard to see on my phone.' }),
    page: z.string({ error: 'INVALID' }).trim().max(PAGE_MAX, 'TOO_LONG').optional().openapi({
      example: '/marketplace',
      description: 'The page the person was on (the path only). Optional.',
    }),
  })
  .openapi('CreateFeedbackRequest');

export type CreateFeedbackBody = z.infer<typeof createFeedbackBodySchema>;

export const listFeedbackQuerySchema = paginationQuerySchema.extend({
  status: z
    .enum(FEEDBACK_STATUSES, { error: 'INVALID' })
    .optional()
    .openapi({ description: 'Only feedback with this status.', example: 'NEW' }),
});

export type ListFeedbackQuery = z.infer<typeof listFeedbackQuerySchema>;

export const updateFeedbackStatusBodySchema = z
  .object({
    status: z.enum(FEEDBACK_STATUSES, {
      error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID'),
    }),
  })
  .openapi('UpdateFeedbackStatusRequest');

export type UpdateFeedbackStatusBody = z.infer<typeof updateFeedbackStatusBodySchema>;

export const adminFeedbackSchema = z
  .object({
    id: idSchema,
    category: z.enum(FEEDBACK_CATEGORIES).openapi({ example: 'PROBLEM' }),
    message: z.string().openapi({ example: 'The price box is hard to see on my phone.' }),
    page: z.string().nullable().openapi({ example: '/marketplace' }),
    userAgent: z.string().nullable().openapi({ example: 'Mozilla/5.0 (Linux; Android 14)' }),
    status: z.enum(FEEDBACK_STATUSES).openapi({ example: 'NEW' }),
    createdAt: z.string().datetime().openapi({ example: '2026-12-23T10:00:00.000Z' }),
    user: z.object({
      id: idSchema,
      name: z.string().openapi({ example: 'Ramesh Kumar' }),
      phone: z.string().openapi({ example: '9876543210' }),
    }),
  })
  .openapi('AdminFeedback');

export const feedbackListResponseSchema = listResponseSchema(
  'FeedbackListResponse',
  adminFeedbackSchema,
);

export const feedbackResponseSchema = successResponseSchema(
  'FeedbackResponse',
  z.object({ feedback: adminFeedbackSchema }),
);

// What the sender gets back: only a thank-you id. Nothing else.
export const feedbackCreatedResponseSchema = successResponseSchema(
  'FeedbackCreatedResponse',
  z.object({ id: idSchema }),
);
