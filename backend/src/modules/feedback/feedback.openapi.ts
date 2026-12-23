import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  createFeedbackBodySchema,
  feedbackCreatedResponseSchema,
  feedbackListResponseSchema,
  feedbackParamsSchema,
  feedbackResponseSchema,
  listFeedbackQuerySchema,
  updateFeedbackStatusBodySchema,
} from './feedback.schema';

registry.registerPath({
  method: 'post',
  path: '/api/v1/feedback',
  tags: ['Feedback'],
  summary: 'Send feedback about the app',
  description:
    'Any logged-in person. The sender comes from the login, never from the body. The browser text ' +
    '(User-Agent) is saved with it. At most 10 messages per hour for each person (429 after that).',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createFeedbackBodySchema } }, required: true },
  },
  responses: {
    201: {
      description: 'Saved',
      content: { 'application/json': { schema: feedbackCreatedResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/feedback',
  tags: ['Feedback'],
  summary: 'List feedback (admin only)',
  description:
    'Newest first. Use `status` to see only New, Seen or Done. The answer has `meta` with `page`, ' +
    '`pageSize` and `total` (the total follows the filter). A normal user gets 403.',
  security: [{ bearerAuth: [] }],
  request: { query: listFeedbackQuerySchema },
  responses: {
    200: {
      description: 'A page of feedback',
      content: { 'application/json': { schema: feedbackListResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'patch',
  path: '/api/v1/feedback/{id}/status',
  tags: ['Feedback'],
  summary: 'Mark feedback New, Seen or Done (admin only)',
  security: [{ bearerAuth: [] }],
  request: {
    params: feedbackParamsSchema,
    body: {
      content: { 'application/json': { schema: updateFeedbackStatusBodySchema } },
      required: true,
    },
  },
  responses: {
    200: {
      description: 'The updated feedback',
      content: { 'application/json': { schema: feedbackResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
