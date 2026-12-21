import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { nameHiSchema, nameSchema } from '../auth/name';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

// Query of GET /units and GET /commodities.
export const listQuerySchema = z.object({
  includeInactive: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true')
    .openapi({
      type: 'string',
      enum: ['true', 'false'],
      description: 'Admin only: also show what is switched off. Ignored for other users.',
    }),
});

export type ListQuery = z.infer<typeof listQuerySchema>;

export const commodityParamsSchema = z.object({ id: idSchema });

export const unitSchema = z
  .object({
    id: idSchema,
    name: z.string().openapi({ example: 'Litre' }),
    nameHi: z.string().nullable().openapi({ example: 'लीटर' }),
    symbol: z.string().openapi({ example: 'L' }),
    isActive: z.boolean().openapi({ example: true }),
  })
  .openapi('Unit');

export const optionSchema = z
  .object({
    value: z.string().openapi({ example: 'cow' }),
    label: z.string().openapi({ example: 'Cow' }),
    labelHi: z.string().optional().openapi({ example: 'गाय' }),
  })
  .openapi('AttributeOption');

export const attributeSchema = z
  .object({
    id: idSchema,
    key: z.string().openapi({ example: 'fat_percent', description: 'Never changes.' }),
    name: z.string().openapi({ example: 'Fat %' }),
    nameHi: z.string().nullable().openapi({ example: 'वसा %' }),
    type: z.enum(['NUMBER', 'CHOICE']).openapi({ description: 'Never changes.' }),
    unitLabel: z.string().nullable().openapi({ example: '%' }),
    isRequired: z.boolean(),
    min: z.number().nullable().openapi({ example: 0 }),
    max: z.number().nullable().openapi({ example: 15 }),
    options: z
      .array(optionSchema)
      .nullable()
      .openapi({ description: 'The allowed values of a CHOICE. `null` for a NUMBER.' }),
    sortOrder: z.number().int().openapi({ example: 1 }),
    isActive: z.boolean(),
  })
  .openapi('CommodityAttribute');

export const commoditySchema = z
  .object({
    id: idSchema,
    code: z.string().openapi({ example: 'MILK', description: 'Never changes.' }),
    name: z.string().openapi({ example: 'Milk' }),
    nameHi: z.string().nullable().openapi({ example: 'दूध' }),
    isActive: z.boolean(),
    unit: unitSchema.openapi({ description: 'The one unit this commodity is traded in.' }),
    attributes: z.array(attributeSchema),
  })
  .openapi('Commodity');

export const unitsListResponseSchema = successResponseSchema(
  'UnitsListResponse',
  z.array(unitSchema),
);

export const commoditiesListResponseSchema = successResponseSchema(
  'CommoditiesListResponse',
  z.array(commoditySchema),
);

export const commodityResponseSchema = successResponseSchema(
  'CommodityResponse',
  z.object({ commodity: commoditySchema }),
);

// ---- Writing (admin only) ----

const unitNameSchema = nameSchema.openapi({ example: 'Litre' });

const symbolSchema = z
  .string({ error: 'REQUIRED' })
  .trim()
  .min(1, 'REQUIRED')
  .max(10, 'TOO_LONG')
  .openapi({ example: 'L', minLength: 1, maxLength: 10 });

const commodityNameSchema = nameSchema.openapi({ example: 'Milk' });

// Written once, never changed: capital letters, digits and _.
const codeSchema = z
  .string({ error: 'REQUIRED' })
  .trim()
  .min(2, 'TOO_SHORT')
  .max(30, 'TOO_LONG')
  .regex(/^[A-Z0-9_]+$/, 'INVALID')
  .openapi({
    example: 'MILK',
    description: 'Capital letters, digits and _ only. Written once and never changed.',
  });

const missingOrInvalid = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'REQUIRED' : 'INVALID';

const unitIdSchema = z
  .uuid({ error: missingOrInvalid })
  .openapi({ description: 'The id of an active unit.' });

const hasAChange = (body: Record<string, unknown>) =>
  Object.values(body).some((value) => value !== undefined);

export const createUnitBodySchema = z
  .object({ name: unitNameSchema, nameHi: nameHiSchema.optional(), symbol: symbolSchema })
  .openapi('CreateUnitRequest');
export type CreateUnitBody = z.infer<typeof createUnitBodySchema>;

export const updateUnitBodySchema = z
  .object({
    name: unitNameSchema.optional(),
    nameHi: nameHiSchema.optional(),
    symbol: symbolSchema.optional(),
    isActive: z.boolean({ error: 'INVALID' }).optional(),
  })
  .refine(hasAChange, { message: 'NO_CHANGES', path: ['body'] })
  .openapi('UpdateUnitRequest');
export type UpdateUnitBody = z.infer<typeof updateUnitBodySchema>;

export const createCommodityBodySchema = z
  .object({
    code: codeSchema,
    name: commodityNameSchema,
    nameHi: nameHiSchema.optional(),
    unitId: unitIdSchema,
  })
  .openapi('CreateCommodityRequest');
export type CreateCommodityBody = z.infer<typeof createCommodityBodySchema>;

// `code` is not here: it cannot be changed, so it is ignored if sent.
export const updateCommodityBodySchema = z
  .object({
    name: commodityNameSchema.optional(),
    nameHi: nameHiSchema.optional(),
    unitId: unitIdSchema.optional(),
    isActive: z.boolean({ error: 'INVALID' }).optional(),
  })
  .refine(hasAChange, { message: 'NO_CHANGES', path: ['body'] })
  .openapi('UpdateCommodityRequest');
export type UpdateCommodityBody = z.infer<typeof updateCommodityBodySchema>;

export const unitParamsSchema = z.object({ id: idSchema });

export const unitResponseSchema = successResponseSchema(
  'UnitResponse',
  z.object({ unit: unitSchema }),
);
