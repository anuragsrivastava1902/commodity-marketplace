import type { ZodType } from 'zod';
import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  createListingBodySchema,
  listingHistoryResponseSchema,
  listingParamsSchema,
  listingResponseSchema,
  myListingsQuerySchema,
  myListingsResponseSchema,
  updateListingBodySchema,
} from './listings.schema';

const jsonBody = (schema: ZodType) => ({ content: { 'application/json': { schema } } });

const errors = {
  400: errorRef('ValidationError'),
  401: errorRef('Unauthorized'),
  403: errorRef('Forbidden'),
  404: errorRef('NotFound'),
  409: errorRef('Conflict'),
  429: errorRef('TooManyRequests'),
  500: errorRef('InternalError'),
};

registry.registerPath({
  method: 'post',
  path: '/api/v1/listings',
  tags: ['Listings'],
  summary: 'Post stock (saved as a Draft)',
  description:
    'The listing belongs to the business of the person. The unit is always the unit of the ' +
    'commodity: there is no unit field. `quantity` and `pricePerUnit` must be above 0 (up to 3 ' +
    'and 2 decimals). `attributes` are checked with the rules of the commodity (all problems ' +
    'come together; fields are named `attributes.<key>`): `REQUIRED`, `TOO_LOW`, `TOO_HIGH`, ' +
    '`TOO_MANY_DECIMALS`, `INVALID`, `INVALID_CHOICE`, `ATTRIBUTE_NOT_ALLOWED`, `DUPLICATE`.\n\n' +
    'A person **without a business** may send `business` (name, type, phone) and a `locationId`: ' +
    'the business is created in the same transaction, with that village. Its problems are named ' +
    '`business.name`, `business.businessType` and `business.phone` (also `NAME_TAKEN`). ' +
    'Without `business` and without a business the answer is 403 `NO_BUSINESS`. A switched-off ' +
    'business gets 403 `BUSINESS_INACTIVE`. Errors: 404 `COMMODITY_NOT_FOUND`, 400 ' +
    '`COMMODITY_INACTIVE`, 404 `LOCATION_NOT_FOUND`, 400 `LOCATION_MUST_BE_VILLAGE` and ' +
    '`LOCATION_INACTIVE`.',
  security: [{ bearerAuth: [] }],
  request: { body: jsonBody(createListingBodySchema) },
  responses: {
    201: {
      description: 'The new listing (status DRAFT)',
      content: { 'application/json': { schema: listingResponseSchema } },
    },
    ...errors,
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/listings/{id}',
  tags: ['Listings'],
  summary: 'Change a listing (owner business only)',
  description:
    'Send any of `quantity`, `pricePerUnit`, `locationId`, `description` (null or empty removes) ' +
    'and `attributes` (replaces the whole list). At least one, else 400 `NO_CHANGES`. The ' +
    'commodity and the status cannot be changed here. Only a Draft or Active listing can be ' +
    'changed (409 `LISTING_NOT_EDITABLE`). The new quantity cannot be below what is already ' +
    'sold (400 `QUANTITY_BELOW_SOLD`). **All values are checked again with the rules of today**, ' +
    'so an old value that no longer fits must be fixed. Values of attributes that are switched ' +
    'off are kept. Another business gets 404.',
  security: [{ bearerAuth: [] }],
  request: { params: listingParamsSchema, body: jsonBody(updateListingBodySchema) },
  responses: {
    200: {
      description: 'The changed listing',
      content: { 'application/json': { schema: listingResponseSchema } },
    },
    ...errors,
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/listings/{id}/publish',
  tags: ['Listings'],
  summary: 'Publish a Draft (it becomes Active)',
  description:
    'Only Draft → Active is allowed, else 409 `INVALID_STATUS_CHANGE` (the current status is in ' +
    '`details`). The commodity must still be on (400 `COMMODITY_INACTIVE`) and the values must ' +
    'still follow the rules of today (400 with the problems). Writes one event. Another business ' +
    'gets 404.',
  security: [{ bearerAuth: [] }],
  request: { params: listingParamsSchema },
  responses: {
    200: {
      description: 'The listing (status ACTIVE)',
      content: { 'application/json': { schema: listingResponseSchema } },
    },
    ...errors,
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/listings/{id}/cancel',
  tags: ['Listings'],
  summary: 'Cancel a listing (final)',
  description:
    'Draft or Active → Cancelled. A cancelled listing cannot be changed or brought back. Else ' +
    '409 `INVALID_STATUS_CHANGE`. Writes one event. Another business gets 404.',
  security: [{ bearerAuth: [] }],
  request: { params: listingParamsSchema },
  responses: {
    200: {
      description: 'The listing (status CANCELLED)',
      content: { 'application/json': { schema: listingResponseSchema } },
    },
    ...errors,
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/listings/{id}/history',
  tags: ['Listings'],
  summary: 'The history of a listing (owner business only)',
  description: 'Every status change, oldest first. The first event has no `fromStatus`.',
  security: [{ bearerAuth: [] }],
  request: { params: listingParamsSchema },
  responses: {
    200: {
      description: 'The events',
      content: { 'application/json': { schema: listingHistoryResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/listings/mine',
  tags: ['Listings'],
  summary: 'My listings (the listings of my business, newest first)',
  description:
    'With `page` and `pageSize`, an optional `status` (one, or several with commas, for example ' +
    '`DRAFT,ACTIVE`; a wrong one gives 400 `INVALID`) and an optional `commodityId`. A person ' +
    'with no business gets an empty list, not an error. The answer has `meta` with `page`, ' +
    '`pageSize` and `total`. Every item has the same shape as in `POST /listings`.',
  security: [{ bearerAuth: [] }],
  request: { query: myListingsQuerySchema },
  responses: {
    200: {
      description: 'A page of listings',
      content: { 'application/json': { schema: myListingsResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/listings/{id}',
  tags: ['Listings'],
  summary: 'One listing (owner business only for now)',
  description:
    'Only the business that owns the listing can read it. Everyone else, and a made-up id, gets ' +
    '404. Step 1.7 will open Active listings to everybody.',
  security: [{ bearerAuth: [] }],
  request: { params: listingParamsSchema },
  responses: {
    200: {
      description: 'The listing',
      content: { 'application/json': { schema: listingResponseSchema } },
    },
    400: errorRef('ValidationError'),
    401: errorRef('Unauthorized'),
    404: errorRef('NotFound'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});
