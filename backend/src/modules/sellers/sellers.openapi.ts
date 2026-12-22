import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import { sellerParamsSchema, sellerResponseSchema } from './sellers.schema';

registry.registerPath({
  method: 'get',
  path: '/api/v1/sellers/{id}',
  tags: ['Sellers'],
  summary: 'One seller (public)',
  description:
    '**No login needed.** The business name and type, its village (with the place path), since ' +
    'when it is on the marketplace, and how many of its listings are open for sale now. The ' +
    '`phone` is `null` for a visitor and is sent only when a valid token is given. An unknown ' +
    'business and a business that is switched off both give the same 404. The open listings of a ' +
    'seller are read with `GET /api/v1/listings?sellerId=...`. A wrong or old token is a 401. ' +
    'There is a generous limit per IP address (429).',
  security: [{}, { bearerAuth: [] }],
  request: { params: sellerParamsSchema },
  responses: {
    200: {
      description: 'The seller',
      content: { 'application/json': { schema: sellerResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
