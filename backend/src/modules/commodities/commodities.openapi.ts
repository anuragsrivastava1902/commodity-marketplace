import type { ZodType } from 'zod';
import { registry } from '../../docs/registry';
import { errorRef } from '../../docs/shared';
import {
  attributeParamsSchema,
  attributeResponseSchema,
  commoditiesListResponseSchema,
  commodityParamsSchema,
  commodityResponseSchema,
  createAttributeBodySchema,
  createCommodityBodySchema,
  createUnitBodySchema,
  listQuerySchema,
  unitParamsSchema,
  unitResponseSchema,
  unitsListResponseSchema,
  updateAttributeBodySchema,
  updateCommodityBodySchema,
  updateUnitBodySchema,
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
    '`max` are numbers. **No login needed** (the marketplace filter uses it); a wrong or old token ' +
    'is still a 401.',
  security: [{}, { bearerAuth: [] }],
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

const writeErrors = {
  400: errorRef('ValidationError'),
  401: errorRef('Unauthorized'),
  403: errorRef('Forbidden'),
  404: errorRef('NotFound'),
  409: errorRef('Conflict'),
  429: errorRef('TooManyRequests'),
  500: errorRef('InternalError'),
};

const jsonBody = (schema: ZodType) => ({
  content: { 'application/json': { schema } },
  required: true,
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/units',
  tags: ['Commodities'],
  summary: 'Add a unit (admin only)',
  description:
    'The same name (letter case ignored) gives 409 `NAME_TAKEN`; the same symbol gives 409 ' +
    '`SYMBOL_TAKEN`.',
  security: [{ bearerAuth: [] }],
  request: { body: jsonBody(createUnitBodySchema) },
  responses: {
    201: {
      description: 'The new unit',
      content: { 'application/json': { schema: unitResponseSchema } },
    },
    ...writeErrors,
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/units/{id}',
  tags: ['Commodities'],
  summary: 'Change or switch off a unit (admin only)',
  description:
    'Send any of `name`, `nameHi`, `symbol` and `isActive` (at least one, else 400 `NO_CHANGES`). ' +
    'Switching off a unit that an active commodity uses gives 409 `UNIT_IN_USE`. There is no delete.',
  security: [{ bearerAuth: [] }],
  request: { params: unitParamsSchema, body: jsonBody(updateUnitBodySchema) },
  responses: {
    200: {
      description: 'The updated unit',
      content: { 'application/json': { schema: unitResponseSchema } },
    },
    ...writeErrors,
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/commodities',
  tags: ['Commodities'],
  summary: 'Add a commodity (admin only)',
  description:
    'The `code` (capital letters, digits and `_`) is written once and never changed. The same ' +
    'code gives 409 `CODE_TAKEN`; the same name (letter case ignored) gives 409 `NAME_TAKEN`. ' +
    'The unit must exist (404 `UNIT_NOT_FOUND`) and be switched on (400 `UNIT_INACTIVE`).',
  security: [{ bearerAuth: [] }],
  request: { body: jsonBody(createCommodityBodySchema) },
  responses: {
    201: {
      description: 'The new commodity',
      content: { 'application/json': { schema: commodityResponseSchema } },
    },
    ...writeErrors,
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/commodities/{id}',
  tags: ['Commodities'],
  summary: 'Change or switch off a commodity (admin only)',
  description:
    'Send any of `name`, `nameHi`, `unitId` and `isActive` (at least one, else 400 `NO_CHANGES`). ' +
    'The `code` cannot be changed (it is ignored if sent). A new unit must be switched on; ' +
    'keeping the same unit is always allowed. **Once the commodity has any listing (any ' +
    'status) its unit cannot be changed**: 409 `COMMODITY_HAS_LISTINGS` in field `unitId`. ' +
    'Other fields can still change. There is no delete.',
  security: [{ bearerAuth: [] }],
  request: { params: commodityParamsSchema, body: jsonBody(updateCommodityBodySchema) },
  responses: {
    200: {
      description: 'The updated commodity',
      content: { 'application/json': { schema: commodityResponseSchema } },
    },
    ...writeErrors,
  },
});

registry.registerPath({
  method: 'post',
  path: '/api/v1/commodities/{id}/attributes',
  tags: ['Commodities'],
  summary: 'Add a quality detail to a commodity (admin only)',
  description:
    'The `key` (lower case letters, digits and `_`) and the `type` are written once and never ' +
    'changed. Rules by type: a `NUMBER` may have `min`, `max` (min not above max: `MIN_ABOVE_MAX`, ' +
    'up to 4 decimals) and `unitLabel`, and must not have `options` (`OPTIONS_NOT_ALLOWED`). A ' +
    '`CHOICE` needs `options` (at least 2: `OPTIONS_TOO_FEW`, each `value` unique: ' +
    '`OPTION_VALUE_TAKEN`) and must not have `min`, `max` (`RANGE_NOT_ALLOWED`) or `unitLabel` ' +
    '(`UNIT_LABEL_NOT_ALLOWED`). Same key: 409 `KEY_TAKEN`; same name (letter case ignored): 409 ' +
    '`NAME_TAKEN`. Without `sortOrder` the new detail goes to the end. Adding to a switched-off ' +
    'commodity is allowed. Example NUMBER: `{ "key": "fat_percent", "name": "Fat %", "type": ' +
    '"NUMBER", "unitLabel": "%", "isRequired": true, "min": 0, "max": 15 }`. Example CHOICE: ' +
    '`{ "key": "grade", "name": "Grade", "type": "CHOICE", "options": [{ "value": "a", "label": ' +
    '"A" }, { "value": "b", "label": "B" }] }`.',
  security: [{ bearerAuth: [] }],
  request: { params: commodityParamsSchema, body: jsonBody(createAttributeBodySchema) },
  responses: {
    201: {
      description: 'The new detail',
      content: { 'application/json': { schema: attributeResponseSchema } },
    },
    ...writeErrors,
  },
});

registry.registerPath({
  method: 'put',
  path: '/api/v1/commodities/{id}/attributes/{attributeId}',
  tags: ['Commodities'],
  summary: 'Change or switch off a quality detail (admin only)',
  description:
    'Send any of `name`, `nameHi`, `unitLabel`, `isRequired`, `min`, `max`, `options`, ' +
    '`sortOrder` and `isActive` (at least one, else 400 `NO_CHANGES`). The `key` and the `type` ' +
    'cannot be changed (ignored if sent). `options` replaces the whole list. The same type rules ' +
    'as for adding apply, using the saved type. An attribute id that belongs to another ' +
    'commodity gives 404. Step 1.6 will decide how old listing values are treated when a range ' +
    'or a choice changes. There is no delete.',
  security: [{ bearerAuth: [] }],
  request: { params: attributeParamsSchema, body: jsonBody(updateAttributeBodySchema) },
  responses: {
    200: {
      description: 'The updated detail',
      content: { 'application/json': { schema: attributeResponseSchema } },
    },
    ...writeErrors,
  },
});
