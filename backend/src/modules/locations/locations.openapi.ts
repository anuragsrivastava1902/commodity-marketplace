import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  createdLocationResponseSchema,
  createLocationBodySchema,
  listLocationsQuerySchema,
  locationParamsSchema,
  locationResponseSchema,
  locationsListResponseSchema,
  updateLocationBodySchema,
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
    'has more than 1000. An unknown `parentId` gives 404. **No login needed** (the marketplace ' +
    'filter uses it); a wrong or old token is still a 401.',
  security: [{}, { bearerAuth: [] }],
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
    'its id, so old data can still show its name. **No login needed**; a wrong or old token is ' +
    'still a 401.',
  security: [{}, { bearerAuth: [] }],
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

registry.registerPath({
  method: 'post',
  path: '/api/v1/locations',
  tags: ['Locations'],
  summary: 'Add a place (admin only)',
  description:
    'The levels are fixed: a STATE has no parent, a DISTRICT goes under a STATE, a BLOCK under a ' +
    'DISTRICT and a VILLAGE (a gram panchayat) under a BLOCK. Wrong parent: 400 with the code ' +
    '`PARENT_REQUIRED`, `PARENT_NOT_ALLOWED`, `PARENT_WRONG_TYPE` or `PARENT_INACTIVE` (the parent ' +
    'is switched off). Unknown parent: 404. The same name under the same parent (letter case ' +
    'ignored) gives 409 `NAME_TAKEN`, also for states.',
  security: [{ bearerAuth: [] }],
  request: {
    body: { content: { 'application/json': { schema: createLocationBodySchema } }, required: true },
  },
  responses: {
    201: {
      description: 'The new place',
      content: { 'application/json': { schema: createdLocationResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    404: errorRef('NotFound'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/locations/{id}',
  tags: ['Locations'],
  summary: 'Rename, add a Hindi name, or switch a place off or on (admin only)',
  description:
    'Send any of `name`, `nameHi` and `isActive` (at least one). `nameHi: null` or an empty text ' +
    'removes the Hindi name. The `type`, the `parentId` and the `code` cannot be changed (they are ' +
    'ignored if sent). Switching a place off does not change its children: they stay as they are, ' +
    'but they cannot be reached through the dropdowns, because their parent is hidden. There is ' +
    'no delete.',
  security: [{ bearerAuth: [] }],
  request: {
    params: locationParamsSchema,
    body: { content: { 'application/json': { schema: updateLocationBodySchema } }, required: true },
  },
  responses: {
    200: {
      description: 'The updated place',
      content: { 'application/json': { schema: createdLocationResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    403: errorRef('Forbidden'),
    404: errorRef('NotFound'),
    409: errorRef('Conflict'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
