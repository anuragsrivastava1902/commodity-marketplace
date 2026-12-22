import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';
import { nameSchema } from '../auth/name';
import { phoneSchema } from '../auth/phone';
import { businessTypeSchema } from '../organisations/organisations.schema';
import { isRealDay } from './availableUntil';
import { descriptionSchema, priceSchema, quantitySchema } from './listingFields';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

const missingOrInvalid = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'REQUIRED' : 'INVALID';

export const listingParamsSchema = z.object({ id: idSchema });

// One quality value the seller typed: a number for a NUMBER, the option `value` for a CHOICE.
// What is right for the attribute is checked in the service with the rules of the commodity.
const attributeValueSchema = z
  .object({
    key: z.string({ error: missingOrInvalid }).trim().min(1, 'REQUIRED').max(40, 'INVALID'),
    value: z.unknown(),
  })
  .openapi('ListingValueInput');

const attributesSchema = z
  .array(attributeValueSchema, { error: 'INVALID' })
  .max(100, 'TOO_MANY')
  .openapi({
    description:
      'The quality values, for example `[{ "key": "fat_percent", "value": 4.5 }]`. A number for a ' +
      'NUMBER attribute, the option `value` for a CHOICE attribute.',
  });

const locationIdSchema = z.uuid({ error: 'INVALID' }).openapi({
  description:
    'The id of a village where the stock is. Default: the village of the business. Required for ' +
    'the very first listing of a person who has no business yet.',
});

// A person with no business sets it up together with the first listing (one tap).
export const newBusinessSchema = z
  .object({
    name: nameSchema.openapi({ example: 'Ramesh Kumar' }),
    businessType: businessTypeSchema,
    phone: phoneSchema,
  })
  .openapi('ListingNewBusiness', {
    description:
      'Only used when the person has no business yet: the business is created together with the ' +
      'listing. Ignored when the person already has a business.',
  });

// A day, written YYYY-MM-DD. The rules "today or later, at most 365 days" are checked in the
// service (they need today's date in India) and give DATE_IN_PAST or DATE_TOO_FAR.
const dayText = z
  .string({ error: 'INVALID' })
  .refine(isRealDay, 'INVALID')
  .openapi({ example: '2026-12-31', description: 'A day, written YYYY-MM-DD (India time).' });

const availableUntilSchema = dayText
  .nullable()
  .optional()
  .openapi({
    description:
      'The last day the listing is open for sale (India time): today or later, at most 365 days ' +
      'ahead. Empty or `null` = until cancelled. On update, `null` removes the date.',
  });

// Body of POST /listings. Any other field (status, unit, quantityAvailable...) is ignored.
export const createListingBodySchema = z
  .object({
    commodityId: z
      .uuid({ error: missingOrInvalid })
      .openapi({ description: 'An active commodity.' }),
    quantity: quantitySchema,
    pricePerUnit: priceSchema,
    locationId: locationIdSchema.optional(),
    description: descriptionSchema.optional(),
    availableUntil: availableUntilSchema,
    attributes: attributesSchema.optional(),
    business: newBusinessSchema.optional(),
  })
  .openapi('CreateListingRequest');

export type CreateListingBody = z.infer<typeof createListingBodySchema>;

// Body of PUT /listings/:id. `commodityId` and the status cannot be changed and are ignored.
export const updateListingBodySchema = z
  .object({
    quantity: quantitySchema.optional(),
    pricePerUnit: priceSchema.optional(),
    locationId: locationIdSchema.optional(),
    description: descriptionSchema.optional(),
    availableUntil: availableUntilSchema,
    attributes: attributesSchema.optional().openapi({
      description: 'Replaces the WHOLE list of quality values of the listing.',
    }),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'NO_CHANGES',
    path: ['body'],
  })
  .openapi('UpdateListingRequest');

export type UpdateListingBody = z.infer<typeof updateListingBodySchema>;

// Body of POST /listings/:id/renew. The new date is required.
export const renewListingBodySchema = z
  .object({ availableUntil: dayText })
  .openapi('RenewListingRequest');

export type RenewListingBody = z.infer<typeof renewListingBodySchema>;

// ---- What we send out ----

const STATUSES = [
  'DRAFT',
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'SOLD',
  'EXPIRED',
  'CANCELLED',
] as const;

const statusSchema = z.enum(STATUSES).openapi({ example: 'DRAFT' });

const pathItemSchema = z.object({
  id: idSchema,
  name: z.string().openapi({ example: 'Rudauli' }),
  nameHi: z.string().nullable().openapi({ example: 'रुदौली' }),
  type: z.enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE']).openapi({ example: 'VILLAGE' }),
});

export const listingSchema = z
  .object({
    id: idSchema,
    status: statusSchema,
    commodity: z.object({
      id: idSchema,
      code: z.string().openapi({ example: 'MILK' }),
      name: z.string().openapi({ example: 'Milk' }),
      nameHi: z.string().nullable().openapi({ example: 'दूध' }),
    }),
    unit: z
      .object({
        name: z.string().openapi({ example: 'Litre' }),
        nameHi: z.string().nullable().openapi({ example: 'लीटर' }),
        symbol: z.string().openapi({ example: 'L' }),
      })
      .openapi({
        description: 'Always the unit of the commodity. A listing has no unit of its own.',
      }),
    quantityTotal: z.number().openapi({ example: 500 }),
    quantityAvailable: z.number().openapi({ example: 500 }),
    pricePerUnit: z.number().openapi({ example: 50 }),
    location: pathItemSchema.extend({
      path: z.array(pathItemSchema).openapi({ description: 'From the state down to the village.' }),
    }),
    description: z.string().nullable().openapi({ example: 'Fresh milk, collected every morning.' }),
    attributes: z.array(
      z.object({
        key: z.string().openapi({ example: 'fat_percent' }),
        name: z.string().openapi({ example: 'Fat %' }),
        nameHi: z.string().nullable(),
        type: z.enum(['NUMBER', 'CHOICE']),
        unitLabel: z.string().nullable().openapi({ example: '%' }),
        value: z.union([z.number(), z.string()]).openapi({ example: 4.5 }),
        label: z.string().nullable().openapi({ description: 'The label of a chosen option.' }),
        labelHi: z.string().nullable(),
      }),
    ),
    seller: z
      .object({
        id: idSchema.openapi({ description: 'The id of the business (not of a person).' }),
        name: z.string().openapi({ example: 'Shree Ram Dairy' }),
        businessType: businessTypeSchema,
        phone: z.string().nullable().openapi({
          example: '9123456789',
          description: 'The business phone. `null` for a visitor: only a logged-in person gets it.',
        }),
        location: pathItemSchema.extend({
          path: z.array(pathItemSchema).openapi({ description: 'The village of the business.' }),
        }),
      })
      .openapi({
        description:
          'The business that sells. `id` is the id of the business (it opens the seller page); the id of a person is never sent.',
      }),
    isMine: z.boolean().openapi({
      description: 'True when the listing belongs to the business of the person who asks.',
    }),
    publishedAt: z.string().nullable().openapi({ example: '2026-12-21T10:00:00.000Z' }),
    closedAt: z.string().nullable().openapi({
      example: '2026-12-31T10:00:00.000Z',
      description:
        'When a closed listing (Sold, Expired, Cancelled) was closed: the time of its last status change. null for an open one.',
    }),
    availableUntil: z.string().nullable().openapi({
      example: '2026-12-31',
      description: 'The last day the listing is open (YYYY-MM-DD, India). null = until cancelled.',
    }),
    createdAt: z.string().openapi({ example: '2026-12-21T10:00:00.000Z' }),
    updatedAt: z.string().openapi({ example: '2026-12-21T10:00:00.000Z' }),
  })
  .openapi('Listing');

export const listingResponseSchema = successResponseSchema(
  'ListingResponse',
  z.object({ listing: listingSchema }),
);

export const listingEventSchema = z
  .object({
    id: idSchema,
    fromStatus: statusSchema.nullable().openapi({ description: 'Empty for the first event.' }),
    toStatus: statusSchema,
    changedBy: z
      .object({ id: idSchema, name: z.string().openapi({ example: 'Ramesh Kumar' }) })
      .nullable()
      .openapi({ description: 'null = the system (the expiry job).' }),
    createdAt: z.string().openapi({ example: '2026-12-21T10:00:00.000Z' }),
  })
  .openapi('ListingEvent');

export const listingHistoryResponseSchema = successResponseSchema(
  'ListingHistoryResponse',
  z.object({ events: z.array(listingEventSchema) }),
);

// ---- Answer of GET /listings/mine/counts ----

export const myListingCountsResponseSchema = successResponseSchema(
  'MyListingCountsResponse',
  z.object({
    counts: z
      .object({
        DRAFT: z.number().int(),
        ACTIVE: z.number().int(),
        PARTIALLY_FULFILLED: z.number().int(),
        SOLD: z.number().int(),
        EXPIRED: z.number().int(),
        CANCELLED: z.number().int(),
      })
      .openapi({ description: 'How many listings of my business are in each status.' }),
  }),
);

// ---- Query of GET /listings/mine ----

const STATUS_LIST = new Set<string>(STATUSES);

export const myListingsQuerySchema = paginationQuerySchema
  .extend({
    status: z
      .string({ error: 'INVALID' })
      .trim()
      .optional()
      .transform((value, ctx) => {
        if (!value) return undefined;
        const wanted = value.split(',').map((part) => part.trim());
        if (wanted.some((part) => !STATUS_LIST.has(part))) {
          ctx.issues.push({ code: 'custom', message: 'INVALID', input: value });
          return undefined;
        }
        return [...new Set(wanted)] as (typeof STATUSES)[number][];
      })
      .openapi({
        type: 'string',
        example: 'DRAFT,ACTIVE',
        description: 'One status, or several separated by commas.',
      }),
    group: z
      .enum(['open', 'closed'], { error: 'INVALID' })
      .optional()
      .openapi({
        description:
          '`open` = Draft, Active, Partly sold. `closed` = Sold, Expired, Cancelled (newest closed ' +
          'first). Cannot be used together with `status`.',
      }),
    commodityId: z
      .uuid({ error: 'INVALID' })
      .optional()
      .openapi({ description: 'Only this commodity.' }),
  })
  .refine((query) => !(query.group && query.status), {
    message: 'GROUP_WITH_STATUS',
    path: ['group'],
  });

export type MyListingsQuery = z.infer<typeof myListingsQuerySchema>;

export const myListingsResponseSchema = listResponseSchema('MyListingsResponse', listingSchema);

// ---- Query of GET /listings (the public marketplace list) ----

// A price in the address: plain digits with at most 2 decimals ("40", "52.5"). A word, a minus
// sign or an empty value is INVALID (a coerced number would turn "" into 0).
const priceQuerySchema = z
  .string({ error: 'INVALID' })
  .regex(/^\d{1,7}(\.\d+)?$/, 'INVALID')
  .refine((value) => (value.split('.')[1] ?? '').length <= 2, 'TOO_MANY_DECIMALS')
  .transform(Number);

export const browseQuerySchema = paginationQuerySchema
  .extend({
    pageSize: z.coerce.number().int().min(1).max(50).default(20).openapi({ example: 20 }),
    commodityId: z
      .uuid({ error: 'INVALID' })
      .optional()
      .openapi({ description: 'Only this commodity.' }),
    locationId: z.uuid({ error: 'INVALID' }).optional().openapi({
      description:
        'Only listings whose village is inside this place (a state, district, block or village).',
    }),
    sellerId: z.uuid({ error: 'INVALID' }).optional().openapi({
      description: 'Only the listings of this business (the seller page uses it).',
    }),
    minPrice: priceQuerySchema.optional().openapi({
      type: 'number',
      example: 40,
      description:
        'Only listings with a price per unit of at least this (the number itself is included). At most 2 decimals.',
    }),
    maxPrice: priceQuerySchema.optional().openapi({
      type: 'number',
      example: 70,
      description:
        'Only listings with a price per unit of at most this (the number itself is included). At most 2 decimals.',
    }),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    message: 'MIN_ABOVE_MAX',
    path: ['minPrice'],
  });

export type BrowseQuery = z.infer<typeof browseQuerySchema>;

export const browseResponseSchema = listResponseSchema('MarketplaceResponse', listingSchema);
