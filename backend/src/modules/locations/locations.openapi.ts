import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  listLocationsQuerySchema,
  locationParamsSchema,
  locationResponseSchema,
  locationsListResponseSchema,
} from './locations.schema';

registry.registerPath({
  method: 'get',
  path: '/api/v1/locations',
  tags: ['Locations'],
  summary: 'List places (the states, or the children of a place)',
  description:
    'Without `parentId` you get the states. With `parentId` you get the children of that place ' +
    '(a village has none, so the list is empty). Sorted by name, letter case ignored. Places ' +
    'that are switched off are hidden, except for an admin who sends `includeInactive=true`. ' +
    'There are no pages: a block has a few hundred gram panchayats at most, and one answer never ' +
    'has more than 1000. An unknown `parentId` gives 404.',
  security: [{ bearerAuth: [] }],
  request: { query: listLocationsQuerySchema },
  responses: {
    200: {
      description: 'The places',
      content: { 'application/json': { schema: locationsListResponseSchema } },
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
  path: '/api/v1/locations/{id}',
  tags: ['Locations'],
  summary: 'One place with its full path',
  description:
    'The `path` goes from the state down to the place (the place is the last item), for example ' +
    'Uttar Pradesh, Ayodhya, Rudauli, Amhata. A place that is switched off can still be read by ' +
    'its id, so old data can still show its name.',
  security: [{ bearerAuth: [] }],
  request: { params: locationParamsSchema },
  responses: {
    200: {
      description: 'The place and its path',
      content: { 'application/json': { schema: locationResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
