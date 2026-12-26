import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  NOT_AN_ORDER,
  createEnquiryBodySchema,
  enquiriesListResponseSchema,
  attentionResponseSchema,
  enquiryParamsSchema,
  enquiryResponseSchema,
  listEnquiriesQuerySchema,
  respondBodySchema,
} from './enquiries.schema';

registry.registerPath({
  method: 'post',
  path: '/api/v1/enquiries',
  tags: ['Enquiries'],
  summary: 'Send an enquiry on a supply listing or a buyer requirement',
  description:
    `${NOT_AN_ORDER} The same endpoint serves both directions: a buyer on a supply listing ` +
    '(`sourceType` SUPPLY) and a seller on a buyer requirement (REQUIREMENT). The sender comes ' +
    'from the login. Rules: the source must be open (409 `SOURCE_NOT_OPEN`; a made-up id or a ' +
    'draft gives 404); the quantity is **optional** (just ask, or offer without an amount); not your own post (409 `OWN_SOURCE`); when it is given on a supply listing it ' +
    'cannot be more than the quantity available now (400 `MORE_THAN_AVAILABLE`, nothing is ' +
    'reserved); only ONE Pending enquiry per person and source (409 `ENQUIRY_ALREADY_PENDING`, ' +
    'with the id of the old one in the details); after it is Responded or Closed a new one is ' +
    'allowed. At most 10 per hour and 20 per day for each person (429). The sender business at ' +
    'that time and a snapshot of the source are saved, so the history never changes.',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createEnquiryBodySchema } }, required: true },
  },
  responses: {
    201: {
      description: 'The enquiry',
      content: { 'application/json': { schema: enquiryResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/enquiries',
  tags: ['Enquiries'],
  summary: 'My Sent or Received enquiries',
  description:
    '`box=sent`: enquiries I sent. `box=received`: enquiries sent to my business (empty for a ' +
    'person with no business). Newest first, in pages, optional `status`. Each row has the ' +
    'snapshot and the phone of both sides. Only the sender and the receiver can read an enquiry.',
  security: [{ bearerAuth: [] }],
  request: { query: listEnquiriesQuerySchema },
  responses: {
    200: {
      description: 'A page of enquiries',
      content: { 'application/json': { schema: enquiriesListResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/enquiries/attention',
  tags: ['Enquiries'],
  summary: 'What needs me (for the Home page)',
  description:
    'Two kinds: enquiries sent to my business that are still Pending (NEEDS_REPLY), and replies to ' +
    'my enquiries that I have not opened yet, not older than 14 days (HAS_REPLY). Closed enquiries ' +
    'never show. At most 3 rows, newest event first, with the totals. A reply counts as seen the ' +
    'first time the sender opens that enquiry. No phone and no message text in the rows.',
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'The totals and up to 3 rows',
      content: { 'application/json': { schema: attentionResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/enquiries/{id}',
  tags: ['Enquiries'],
  summary: 'One enquiry',
  description:
    'Only for the sender and the receiver. Anybody else (and a made-up id) gets 404. The history ' +
    'stays readable after the listing or the requirement is sold, closed or expired.',
  security: [{ bearerAuth: [] }],
  request: { params: enquiryParamsSchema },
  responses: {
    200: {
      description: 'The enquiry',
      content: { 'application/json': { schema: enquiryResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/enquiries/{id}/respond',
  tags: ['Enquiries'],
  summary: 'Reply to an enquiry (the receiver only)',
  description:
    'One reply of 1 to 500 letters. The status becomes Responded. A second reply gives 409 ' +
    '`ALREADY_RESPONDED`; a closed enquiry gives 409 `ENQUIRY_CLOSED`. The sender and other ' +
    'businesses get 404.',
  security: [{ bearerAuth: [] }],
  request: {
    params: enquiryParamsSchema,
    body: { content: { 'application/json': { schema: respondBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'The enquiry with the reply',
      content: { 'application/json': { schema: enquiryResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/enquiries/{id}/close',
  tags: ['Enquiries'],
  summary: 'Close an enquiry (the sender or the receiver)',
  description:
    'A Pending or Responded enquiry can be closed. A closed one never changes (409 `ALREADY_CLOSED`).',
  security: [{ bearerAuth: [] }],
  request: { params: enquiryParamsSchema },
  responses: {
    200: {
      description: 'The closed enquiry',
      content: { 'application/json': { schema: enquiryResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
