import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  commoditiesListResponseSchema,
  commodityParamsSchema,
  commodityResponseSchema,
  listQuerySchema,
  unitsListResponseSchema,
} from './commodities.schema';

const readErrors = {
  400: errorRef('ValidationError'),
  401: errorRef('Unauthorized'),
  429: errorRef('TooManyRequests'),
  500: errorRef('InternalError'),
};

registry.registerPath({
  method: 'get',
  path: '/api/v1/units',
  tags: ['Commodities'],
  summary: 'List the units (Litre, Kilogram, Quintal...)',
  description:
    'Sorted by name, letter case ignored. Units that are switched off are hidden, except for an ' +
    'admin who sends `includeInactive=true`.',
  security: [{ bearerAuth: [] }],
  request: { query: listQuerySchema },
  responses: {
    200: {
      description: 'The units',
      content: { 'application/json': { schema: unitsListResponseSchema } },
    },
    ...readErrors,
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/commodities',
  tags: ['Commodities'],
  summary: 'List the commodities, each with its unit and its quality details',
  description:
    'Sorted by name, letter case ignored. Each commodity has its one `unit` and its `attributes` ' +
    'in `sortOrder` (then name). The "Post stock" form is built from them. Things that are ' +
    'switched off are hidden, except for an admin who sends `includeInactive=true`. `min` and ' +
    '`max` are numbers.',
  security: [{ bearerAuth: [] }],
  request: { query: listQuerySchema },
  responses: {
    200: {
      description: 'The commodities',
      content: { 'application/json': { schema: commoditiesListResponseSchema } },
    },
    ...readErrors,
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/commodities/{id}',
  tags: ['Commodities'],
  summary: 'One commodity with its unit and its quality details',
  description:
    'A commodity that is switched off gives 404 for a normal user (the same as an unknown id). ' +
    'An admin can read it, with all its attributes.',
  security: [{ bearerAuth: [] }],
  request: { params: commodityParamsSchema },
  responses: {
    200: {
      description: 'The commodity',
      content: { 'application/json': { schema: commodityResponseSchema } },
    },
    ...readErrors,
    404: errorRef('NotFound'),
  },
});
