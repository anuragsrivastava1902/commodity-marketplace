import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  createTapBodySchema,
  listTapsQuerySchema,
  tapCountQuerySchema,
  tapCountResponseSchema,
  tapCreatedResponseSchema,
  tapsListResponseSchema,
} from './contactTaps.schema';

const NOT_PROOF = 'A tap is NOT proof that a call was made (the person may cancel the call).';

registry.registerPath({
  method: 'post',
  path: '/api/v1/contact-taps',
  tags: ['Contact taps'],
  summary: 'Count a tap on a phone number',
  description:
    'Called in the background when a logged-in person taps Call on a listing, a requirement or a ' +
    'seller page. The same person and the same source count once in 10 minutes (`counted: false` ' +
    'after that). Tapping your own number is not counted. A hidden or unknown source gives 404. ' +
    'At most 60 per person per hour. ' +
    NOT_PROOF,
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createTapBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'Done',
      content: { 'application/json': { schema: tapCreatedResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/contact-taps/count',
  tags: ['Contact taps'],
  summary: 'How many times my phone number was tapped',
  description:
    'Only the owner of the listing, the requirement or the business. Only a number, never names. ' +
    'Anyone else gets 404. ' +
    NOT_PROOF,
  security: [{ bearerAuth: [] }],
  request: { query: tapCountQuerySchema },
  responses: {
    200: {
      description: 'The number of taps',
      content: { 'application/json': { schema: tapCountResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/contact-taps',
  tags: ['Contact taps'],
  summary: 'List who tapped a phone number (admin only)',
  description:
    'Newest first. Filters: `type`, `from` and `to` (days, India time, both included). The answer ' +
    'has `meta` with `page`, `pageSize` and `total`. A normal user gets 403. ' +
    NOT_PROOF,
  security: [{ bearerAuth: [] }],
  request: { query: listTapsQuerySchema },
  responses: {
    200: {
      description: 'A page of taps',
      content: { 'application/json': { schema: tapsListResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
