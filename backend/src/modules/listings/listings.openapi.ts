import type { ZodType } from 'zod';
import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  browseQuerySchema,
  browseResponseSchema,
  createListingBodySchema,
  listingHistoryResponseSchema,
  listingParamsSchema,
  listingResponseSchema,
  myListingCountsResponseSchema,
  myListingsQuerySchema,
  myListingsResponseSchema,
  renewListingBodySchema,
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
  method: 'post',
  path: '/api/v1/listings/{id}/renew',
  tags: ['Listings'],
  summary: 'Renew an expired listing with a new date',
  description:
    'Expired → Active, with a new `availableUntil` (required: today or later, at most 365 days ' +
    'ahead; else 400 `DATE_IN_PAST` or `DATE_TOO_FAR`). `publishedAt` is set to now, so the ' +
    'listing is new in the marketplace. The commodity must be switched on and the values must ' +
    "follow today's rules (as in publish). Any other status gives 409 `INVALID_STATUS_CHANGE`. " +
    'Writes one event. Another business gets 404.',
  security: [{ bearerAuth: [] }],
  request: {
    params: listingParamsSchema,
    body: { ...jsonBody(renewListingBodySchema), required: true },
  },
  responses: {
    200: {
      description: 'The listing (status ACTIVE)',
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
    '`DRAFT,ACTIVE`; a wrong one gives 400 `INVALID`), or instead of it a `group` (`open` or ' +
    '`closed`; `closed` is shown by closing time, newest first, and every closed listing has ' +
    '`closedAt`; using both gives 400 `GROUP_WITH_STATUS`), and an optional `commodityId`. A person ' +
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
  path: '/api/v1/listings/mine/counts',
  tags: ['Listings'],
  summary: 'How many listings I have in each status',
  description:
    'Login needed. Counts the listings of my business by status (`DRAFT`, `ACTIVE`, ' +
    '`PARTIALLY_FULFILLED`, `SOLD`, `EXPIRED`, `CANCELLED`). Every status is in the answer, also ' +
    'with 0. A person with no business gets all zeros. Used for the chips in My listings.',
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: 'The counts',
      content: { 'application/json': { schema: myListingCountsResponseSchema } },
    },
    401: errorRef('Unauthorized'),
    429: errorRef('TooManyRequests'),
    500: errorRef('InternalError'),
  },
});

registry.registerPath({
  method: 'get',
  path: '/api/v1/listings',
  tags: ['Listings'],
  summary: 'The marketplace: open listings of everybody (public)',
  description:
    '**No login needed.** Shows the listings that are open for sale (status Active, business on, ' +
    'commodity on), newest published first. Optional filters: `commodityId`, and `locationId` ' +
    '(a state, district, block or village: a listing matches when its village is inside), and ' +
    '`minPrice` / `maxPrice` (the price of ONE unit, both ends included, at most 2 decimals; ' +
    'a price is only comparable inside one commodity, so use it with `commodityId`). A word, a ' +
    'negative number, 3 decimals or `minPrice` above `maxPrice` gives 400 `INVALID`, ' +
    '`TOO_MANY_DECIMALS` or `MIN_ABOVE_MAX`. `pageSize` is 1 to 50. An unknown id gives an empty list. The seller phone is `null` ' +
    'for a visitor and is sent only when a valid token is given. A wrong or old token is a 401. ' +
    'There is a generous limit per IP address (429).',
  security: [{}, { bearerAuth: [] }],
  request: { query: browseQuerySchema },
  responses: {
    200: {
      description: 'A page of listings',
      content: { 'application/json': { schema: browseResponseSchema } },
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
  summary: 'One listing (public when it is open for sale)',
  description:
    '**No login needed** for a listing that is open for sale. The owner business can read its ' +
    'own listing in any status. For everyone else a Draft, a Cancelled listing, a listing of a ' +
    'switched-off business or commodity, and a made-up id all give the same 404. `seller.phone` ' +
    'is `null` for a visitor. `isMine` is true for the owner. A wrong or old token is a 401.',
  security: [{}, { bearerAuth: [] }],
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
