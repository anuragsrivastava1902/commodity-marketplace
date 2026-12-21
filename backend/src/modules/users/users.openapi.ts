import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  listUsersQuerySchema,
  profileResponseSchema,
  updateProfileBodySchema,
  usersListResponseSchema,
} from './users.schema';

registry.registerPath({
  method: 'get',
  path: '/api/v1/users',
  tags: ['Users'],
  summary: 'List all users (admin only)',
  description:
    'Newest users first. Use `search` to find users whose name contains a text (any letter case). ' +
    'The answer has `meta` with `page`, `pageSize` and `total` (the total follows the search). ' +
    'A page after the last one gives an empty list. A normal user gets 403.',
  security: [{ bearerAuth: [] }],
  request: { query: listUsersQuerySchema },
  responses: {
    200: {
      description: 'A page of users',
      content: { 'application/json': { schema: usersListResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/users/me',
  tags: ['Users'],
  summary: 'See my profile',
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'My profile',
      content: { 'application/json': { schema: profileResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/users/me',
  tags: ['Users'],
  summary: 'Change my name',
  description:
    'Only `name` can be changed. Other fields (phone, role, active) are ignored and never saved.',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: updateProfileBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'My updated profile',
      content: { 'application/json': { schema: profileResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
