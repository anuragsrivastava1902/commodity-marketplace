import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  createdOrganisationResponseSchema,
  createOrganisationBodySchema,
  myOrganisationResponseSchema,
} from './organisations.schema';

registry.registerPath({
  method: 'post',
  path: '/api/v1/organisations',
  tags: ['Organisations'],
  summary: 'Set up my business',
  description:
    'Creates a business and makes the logged-in person its owner (both are saved together). ' +
    'The place must be a village (gram panchayat) that is switched on: `LOCATION_MUST_BE_VILLAGE` ' +
    'or `LOCATION_INACTIVE` (400), or 404 for an unknown place. A person can have only one ' +
    'business for now: a second one gives 409 `ALREADY_HAS_ORGANISATION`. The same name at the ' +
    'same place (letter case ignored) gives 409 `NAME_TAKEN`.',
  security: [{ bearerAuth: [] }],
  request: {
    body: {
      content: { 'application/json': { schema: createOrganisationBodySchema } },
      required: true,
    },
  },
  responses: {
    201: {
      description: 'The new business',
      content: { 'application/json': { schema: createdOrganisationResponseSchema } },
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
  path: '/api/v1/organisations/me',
  tags: ['Organisations'],
  summary: 'My business',
  description:
    'The business of the logged-in person, with their role in it and the full path of its place. ' +
    'When the person has not set up a business yet, `organisation` is `null` (the answer is still ' +
    '200). A business that is switched off is returned with `isActive: false`.',
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'My business, or null',
      content: { 'application/json': { schema: myOrganisationResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
