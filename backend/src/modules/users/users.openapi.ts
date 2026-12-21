import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import { listUsersQuerySchema, usersListResponseSchema } from './users.schema';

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
