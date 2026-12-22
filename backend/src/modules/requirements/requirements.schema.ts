import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';
import { isRealDay } from '../listings/availableUntil';
import { descriptionSchema, priceSchema, quantitySchema } from '../listings/listingFields';
import { nameSchema } from '../auth/name';
import { phoneSchema } from '../auth/phone';
import { businessTypeSchema } from '../organisations/organisations.schema';
import { REQUIREMENT_STATUSES } from './requirementStatus';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const NOT_AN_ORDER =
  "A buyer requirement is NOT an order and NOT a purchase. It does not reserve any seller's stock, does not promise to buy, and creates no transaction.";

export const requirementParamsSchema = z.object({ id: idSchema });

export const FREQUENCIES = ['ONE_TIME', 'DAILY', 'WEEKLY', 'MONTHLY'] as const;
const frequencySchema = z
  .enum(FREQUENCIES, { error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
  .openapi({ example: 'DAILY', description: 'How often the buyer needs it.' });

// A day, written YYYY-MM-DD. Today or later and at most 90 days ahead is checked in the service
// (it needs today's date in India): DATE_IN_PAST or DATE_TOO_FAR.
const validUntilSchema = z
  .string({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
  .refine(isRealDay, 'INVALID')
  .openapi({
    example: '2026-12-31',
    description:
      'The last day the requirement is open (India time): today or later, at most 90 days ahead.',
  });

const placeIdSchema = z
  .uuid({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
  .openapi({ description: 'A place of ANY level: a state, district, block or village.' });

// One quality need: a min and/or a max for a NUMBER attribute, or a list of accepted options for
// a CHOICE attribute. What is right for the attribute is checked in the service.
const qualityInputSchema = z
  .object({
    key: z.string({ error: 'INVALID' }).trim().min(1, 'REQUIRED').max(40, 'INVALID'),
    min: z.unknown().optional(),
    max: z.unknown().optional(),
    accepted: z.unknown().optional(),
  })
  .openapi('QualityRequirementInput');

const qualityRequirementsSchema = z
  .array(qualityInputSchema, { error: 'INVALID' })
  .max(100, 'TOO_MANY')
  .openapi({
    description:
      'Optional quality needs, for example `[{ "key": "fat_percent", "min": 6.5 }, { "key": ' +
      '"milk_type", "accepted": ["buffalo"] }]`. On update the list replaces the whole old list.',
  });

// A person with no business sets it up with the first requirement. The business needs a village.
export const newBusinessSchema = z
  .object({
    name: nameSchema.openapi({ example: 'Ramesh Kumar' }),
    businessType: businessTypeSchema,
    phone: phoneSchema,
    locationId: z
      .uuid({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
      .openapi({ description: 'The VILLAGE of the business.' }),
  })
  .openapi('RequirementNewBusiness', {
    description:
      'Only used when the person has no business yet: the business is created together with ' +
      'the requirement. Ignored when the person already has a business.',
  });

export const createRequirementBodySchema = z
  .object({
    commodityId: z
      .uuid({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
      .openapi({ description: 'An active commodity. It cannot be changed later.' }),
    quantity: quantitySchema.openapi({ description: 'How much is needed, in the commodity unit.' }),
    frequency: frequencySchema,
    expectedPricePerUnit: priceSchema.nullable().optional().openapi({
      description: 'Optional price for one unit. null on update removes it.',
    }),
    description: descriptionSchema.optional(),
    locationId: placeIdSchema,
    validUntil: validUntilSchema,
    qualityRequirements: qualityRequirementsSchema.optional(),
    business: newBusinessSchema.optional(),
  })
  .openapi('CreateRequirementRequest', { description: NOT_AN_ORDER });

export type CreateRequirementBody = z.infer<typeof createRequirementBodySchema>;

export const updateRequirementBodySchema = z
  .object({
    quantity: quantitySchema.optional(),
    frequency: frequencySchema.optional(),
    expectedPricePerUnit: priceSchema.nullable().optional(),
    description: descriptionSchema.optional(),
    locationId: placeIdSchema.optional(),
    validUntil: validUntilSchema.optional(),
    qualityRequirements: qualityRequirementsSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'NO_CHANGES',
    path: ['body'],
  })
  .openapi('UpdateRequirementRequest');

export type UpdateRequirementBody = z.infer<typeof updateRequirementBodySchema>;

export const renewRequirementBodySchema = z
  .object({ validUntil: validUntilSchema })
  .openapi('RenewRequirementRequest');

export type RenewRequirementBody = z.infer<typeof renewRequirementBodySchema>;

// ---- What we send out ----

const pathItemSchema = z.object({
  id: idSchema,
  name: z.string().openapi({ example: 'Rudauli' }),
  nameHi: z.string().nullable().openapi({ example: 'रुदौली' }),
  type: z.enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE']).openapi({ example: 'DISTRICT' }),
});

const placeSchema = pathItemSchema.extend({
  path: z.array(pathItemSchema).openapi({ description: 'From the state down to this place.' }),
});

export const requirementSchema = z
  .object({
    id: idSchema,
    status: z.enum(REQUIREMENT_STATUSES).openapi({ example: 'ACTIVE' }),
    commodity: z.object({
      id: idSchema,
      code: z.string().openapi({ example: 'MILK' }),
      name: z.string().openapi({ example: 'Milk' }),
      nameHi: z.string().nullable().openapi({ example: 'दूध' }),
    }),
    unit: z.object({
      name: z.string().openapi({ example: 'Litre' }),
      nameHi: z.string().nullable().openapi({ example: 'लीटर' }),
      symbol: z.string().openapi({ example: 'L' }),
    }),
    quantity: z.number().openapi({ example: 500 }),
    frequency: frequencySchema,
    expectedPricePerUnit: z.number().nullable().openapi({ example: 55 }),
    description: z.string().nullable(),
    location: placeSchema,
    qualityRequirements: z.array(
      z.object({
        key: z.string().openapi({ example: 'fat_percent' }),
        name: z.string().openapi({ example: 'Fat %' }),
        nameHi: z.string().nullable(),
        type: z.enum(['NUMBER', 'CHOICE']),
        unitLabel: z.string().nullable().openapi({ example: '%' }),
        min: z.number().nullable().openapi({ example: 6.5 }),
        max: z.number().nullable(),
        accepted: z
          .array(
            z.object({
              value: z.string(),
              label: z.string().nullable(),
              labelHi: z.string().nullable(),
            }),
          )
          .openapi({ description: 'For a CHOICE: the accepted options. Empty for a NUMBER.' }),
      }),
    ),
    validUntil: z.string().openapi({ example: '2026-12-31', description: 'YYYY-MM-DD, India.' }),
    postedAt: z.string().openapi({ example: '2026-12-21T10:00:00.000Z' }),
    isMine: z.boolean(),
    buyer: z
      .object({
        id: idSchema.openapi({ description: 'The id of the business (not of a person).' }),
        name: z.string().openapi({ example: 'Shree Ram Dairy' }),
        businessType: businessTypeSchema,
        phone: z.string().nullable().openapi({
          example: '9123456789',
          description: 'The business phone. `null` for a visitor: only a logged-in person gets it.',
        }),
        location: placeSchema,
      })
      .openapi({ description: 'The business that wants to buy. No id of a person.' }),
  })
  .openapi('Requirement', { description: NOT_AN_ORDER });

export const requirementResponseSchema = successResponseSchema(
  'RequirementResponse',
  z.object({ requirement: requirementSchema }),
);

export const requirementEventSchema = z
  .object({
    id: idSchema,
    fromStatus: z.enum(REQUIREMENT_STATUSES).nullable(),
    toStatus: z.enum(REQUIREMENT_STATUSES),
    changedBy: z
      .object({ id: idSchema, name: z.string() })
      .nullable()
      .openapi({ description: 'null = the system (the expiry job).' }),
    createdAt: z.string(),
  })
  .openapi('RequirementEvent');

export const requirementHistoryResponseSchema = successResponseSchema(
  'RequirementHistoryResponse',
  z.object({ events: z.array(requirementEventSchema) }),
);

// ---- Queries ----

const STATUS_LIST = new Set<string>(REQUIREMENT_STATUSES);

export const myRequirementsQuerySchema = paginationQuerySchema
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
        return [...new Set(wanted)] as (typeof REQUIREMENT_STATUSES)[number][];
      })
      .openapi({ type: 'string', example: 'ACTIVE,PAUSED', description: 'One or more statuses.' }),
    group: z.enum(['open', 'closed'], { error: 'INVALID' }).optional().openapi({
      description:
        '`open` = Active and Paused. `closed` = Closed and Expired. Not together with `status`.',
    }),
  })
  .refine((query) => !(query.group && query.status), {
    message: 'GROUP_WITH_STATUS',
    path: ['group'],
  });

export type MyRequirementsQuery = z.infer<typeof myRequirementsQuerySchema>;

export const requirementListResponseSchema = listResponseSchema(
  'RequirementListResponse',
  requirementSchema,
);

// At most 3 decimals, like a quantity. A word, a minus sign or an empty value is INVALID.
const quantityQuerySchema = z
  .string({ error: 'INVALID' })
  .regex(/^\d{1,9}(\.\d{1,3})?$/, 'INVALID')
  .transform(Number);

export const browseRequirementsQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(50).default(20).openapi({ example: 20 }),
  commodityId: z
    .uuid({ error: 'INVALID' })
    .optional()
    .openapi({ description: 'Only this commodity.' }),
  locationId: z
    .uuid({ error: 'INVALID' })
    .optional()
    .openapi({
      description:
        'A place of any level. A requirement matches when its place is inside this place OR this ' +
        'place is inside its place.',
    }),
  frequency: z.enum(FREQUENCIES, { error: 'INVALID' }).optional(),
  minQuantity: quantityQuerySchema.optional().openapi({
    type: 'number',
    example: 100,
    description: 'Only requirements that ask for at least this much.',
  }),
  buyerId: z.uuid({ error: 'INVALID' }).optional().openapi({
    description: 'Only the requirements of this business.',
  }),
});

export type BrowseRequirementsQuery = z.infer<typeof browseRequirementsQuerySchema>;
