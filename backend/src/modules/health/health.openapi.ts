import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import { healthResponseSchema } from './health.schema';

registry.registerPath({
  method: 'get',
  path: '/api/v1/health',
  tags: ['Health'],
  summary: 'Check that the API is alive',
  description: 'Returns "ok" with the server time. Needs no login. Safe to call at any time.',
  responses: {
    200: {
      description: 'The API is working',
      content: { 'application/json': { schema: healthResponseSchema } },
    },
    500: errorRef('InternalError'),
  },
});
