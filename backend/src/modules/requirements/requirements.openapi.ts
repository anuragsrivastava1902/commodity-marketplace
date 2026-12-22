import type { ZodType } from 'zod';
import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  browseRequirementsQuerySchema,
  createRequirementBodySchema,
  myRequirementsQuerySchema,
  NOT_AN_ORDER,
  renewRequirementBodySchema,
  requirementHistoryResponseSchema,
  requirementListResponseSchema,
  requirementParamsSchema,
  requirementResponseSchema,
  updateRequirementBodySchema,
} from './requirements.schema';

const jsonBody = (schema: ZodType) => ({
  content: { 'application/json': { schema } },
  required: true,
});

const errors = {
  400: errorRef('ValidationError'),
  401: errorRef('Unauthorized'),
  403: errorRef('Forbidden'),
  404: errorRef('NotFound'),
  409: errorRef('Conflict'),
  500: errorRef('InternalError'),
};

const ok = (description: string) => ({
  200: { description, content: { 'application/json': { schema: requirementResponseSchema } } },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/requirements',
  tags: ['Requirements'],
  summary: 'Post a buyer requirement',
  description:
    `${NOT_AN_ORDER} It is Active at once. A person with no business sends \`business\` (with ` +
    'its village) and the business is created together with the requirement. The place can be ' +
    'of any level. `validUntil` is today or later, at most 90 days ahead (`DATE_IN_PAST`, ' +
    '`DATE_TOO_FAR`). A business can have at most 20 open (Active or Paused) requirements: 409 ' +
    '`TOO_MANY_OPEN_REQUIREMENTS`.',
  security: [{ bearerAuth: [] }],
  request: { body: jsonBody(createRequirementBodySchema) },
  responses: {
    201: {
      description: 'The requirement',
      content: { 'application/json': { schema: requirementResponseSchema } },
    },
    ...errors,
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requirements',
  tags: ['Requirements'],
  summary: 'Buyer requirements (public)',
  description:
    `**No login needed.** ${NOT_AN_ORDER} Only open requirements (Active, business on, commodity ` +
    'on, last day not passed), newest posted first. The place filter matches both ways: a ' +
    'requirement is found when its place is inside the chosen place or the chosen place is ' +
    'inside its place. The buyer `phone` is `null` for a visitor. A wrong or old token is 401.',
  security: [{}, { bearerAuth: [] }],
  request: { query: browseRequirementsQuerySchema },
  responses: {
    200: {
      description: 'A page of requirements',
      content: { 'application/json': { schema: requirementListResponseSchema } },
    },
    400: errors[400],
    401: errors[401],
    429: errorRef('TooManyRequests'),
    500: errors[500],
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requirements/mine',
  tags: ['Requirements'],
  summary: 'My requirements (the requirements of my business)',
  description:
    'Newest first. `group=open` = Active and Paused, `group=closed` = Closed and Expired; or ' +
    '`status` (several with commas). Not both (400 `GROUP_WITH_STATUS`). No business = an empty list.',
  security: [{ bearerAuth: [] }],
  request: { query: myRequirementsQuerySchema },
  responses: {
    200: {
      description: 'A page of requirements',
      content: { 'application/json': { schema: requirementListResponseSchema } },
    },
    400: errors[400],
    401: errors[401],
    500: errors[500],
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requirements/{id}',
  tags: ['Requirements'],
  summary: 'One requirement (public when it is open)',
  description:
    'No login needed for an open requirement. The owner business sees its own in any status. ' +
    'A hidden one (Paused, Closed, Expired, date passed, business or commodity off) gives the ' +
    'same 404 as a made-up id. The buyer `phone` is only for logged-in people.',
  security: [{}, { bearerAuth: [] }],
  request: { params: requirementParamsSchema },
  responses: {
    ...ok('The requirement'),
    400: errors[400],
    401: errors[401],
    404: errors[404],
    429: errorRef('TooManyRequests'),
    500: errors[500],
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/requirements/{id}',
  tags: ['Requirements'],
  summary: 'Change a requirement (owner business only)',
  description:
    'Only the fields that are sent change. Only while Active or Paused (else 409 ' +
    '`REQUIREMENT_NOT_EDITABLE`). The commodity cannot change. `qualityRequirements` replaces ' +
    'the whole old list. Another business gets 404.',
  security: [{ bearerAuth: [] }],
  request: { params: requirementParamsSchema, body: jsonBody(updateRequirementBodySchema) },
  responses: { ...ok('The requirement'), ...errors },
});

for (const [action, summary, text] of [
  [
    'pause',
    'Pause a requirement',
    'Active → Paused. It is hidden from the public. The date keeps running.',
  ],
  [
    'resume',
    'Resume a paused requirement',
    'Paused → Active. Refused (409 `DATE_IN_PAST`) when its last day has passed.',
  ],
  [
    'close',
    'Close a requirement (final)',
    'Active or Paused → Closed. Final ("I found a supplier").',
  ],
] as const) {
  registry.registerPath({
    method: 'post',
    path: `/api/v1/requirements/{id}/${action}`,
    tags: ['Requirements'],
    summary,
    description: `${text} Any other status gives 409 \`INVALID_STATUS_CHANGE\`. Writes one event. Another business gets 404.`,
    security: [{ bearerAuth: [] }],
    request: { params: requirementParamsSchema },
    responses: { ...ok('The requirement'), ...errors },
  });
}

registry.registerPath({
  method: 'post',
  path: '/api/v1/requirements/{id}/renew',
  tags: ['Requirements'],
  summary: 'Renew an expired requirement with a new date',
  description:
    'Expired → Active with a new `validUntil` (required, today or later, at most 90 days ahead). ' +
    'Only from Expired (else 409 `INVALID_STATUS_CHANGE`). Counts against the limit of 20 open ' +
    'requirements. Another business gets 404.',
  security: [{ bearerAuth: [] }],
  request: { params: requirementParamsSchema, body: jsonBody(renewRequirementBodySchema) },
  responses: { ...ok('The requirement'), ...errors },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/requirements/{id}/history',
  tags: ['Requirements'],
  summary: 'The history of a requirement (owner business only)',
  description: 'Every status change, oldest first. `changedBy` is null for the system.',
  security: [{ bearerAuth: [] }],
  request: { params: requirementParamsSchema },
  responses: {
    200: {
      description: 'The events',
      content: { 'application/json': { schema: requirementHistoryResponseSchema } },
    },
    ...errors,
  },
});
