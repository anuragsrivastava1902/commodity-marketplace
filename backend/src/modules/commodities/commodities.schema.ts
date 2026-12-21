import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { nameHiSchema, nameSchema } from '../auth/name';
import { commonProblems, typeProblems, type TypedFields } from './attributeRules';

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

// ---- Attributes (quality details) ----

export const attributeParamsSchema = z.object({ id: idSchema, attributeId: idSchema });

// A number that fits the database column (up to 4 decimals, not huge). Never a float surprise.
const decimalPlaces = (x: number) => {
  const text = String(x);
  return text.includes('e') ? 99 : (text.split('.')[1] ?? '').length;
};
const rangeNumber = z
  .number({ error: 'INVALID' })
  .finite('INVALID')
  .refine((x) => Math.abs(x) <= 1_000_000_000, 'INVALID')
  .refine((x) => decimalPlaces(x) <= 4, 'TOO_MANY_DECIMALS');

const attributeKeySchema = z
  .string({ error: 'REQUIRED' })
  .trim()
  .min(2, 'TOO_SHORT')
  .max(40, 'TOO_LONG')
  .regex(/^[a-z][a-z0-9_]*$/, 'INVALID')
  .openapi({
    example: 'fat_percent',
    description: 'Lower case letters, digits and _. Written once and never changed.',
  });

const optionInputSchema = z
  .object({
    value: z
      .string({ error: 'REQUIRED' })
      .trim()
      .min(1, 'REQUIRED')
      .max(40, 'TOO_LONG')
      .regex(/^[a-z0-9_]+$/, 'INVALID')
      .openapi({ example: 'cow' }),
    label: z
      .string({ error: 'REQUIRED' })
      .trim()
      .min(1, 'REQUIRED')
      .max(100, 'TOO_LONG')
      .openapi({ example: 'Cow' }),
    labelHi: nameHiSchema.optional().openapi({ example: 'गाय' }),
  })
  .openapi('AttributeOptionInput');

const optionsSchema = z
  .array(optionInputSchema, { error: 'INVALID' })
  .max(50, 'TOO_MANY')
  .openapi({ description: 'For a CHOICE: at least 2 options. Each `value` is unique.' });

const unitLabelSchema = z
  .string({ error: 'INVALID' })
  .trim()
  .max(20, 'TOO_LONG')
  .nullable()
  .transform((value) => (value ? value : null))
  .openapi({ example: '%', description: 'Shown after a number. Only for NUMBER.' });

const sortOrderSchema = z
  .number({ error: 'INVALID' })
  .int('INVALID')
  .min(0, 'INVALID')
  .max(10_000, 'INVALID');

type Rules = { type?: 'NUMBER' | 'CHOICE' } & TypedFields;

// Adds each problem as a Zod issue with the code as the message and the field as the path.
function addProblems(ctx: z.RefinementCtx, problems: { field: string; code: string }[]) {
  for (const p of problems) {
    ctx.addIssue({ code: 'custom', message: p.code, path: p.field.split('.') });
  }
}

export const createAttributeBodySchema = z
  .object({
    key: attributeKeySchema,
    name: nameSchema.openapi({ example: 'Fat %' }),
    nameHi: nameHiSchema.optional(),
    type: z.enum(['NUMBER', 'CHOICE'], { error: missingOrInvalid }),
    unitLabel: unitLabelSchema.optional(),
    isRequired: z.boolean({ error: 'INVALID' }).optional(),
    min: rangeNumber.nullable().optional(),
    max: rangeNumber.nullable().optional(),
    options: optionsSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .superRefine((body: Rules, ctx) => {
    addProblems(ctx, [...typeProblems(body.type!, body, true), ...commonProblems(body)]);
  })
  .openapi('CreateAttributeRequest');
export type CreateAttributeBody = z.infer<typeof createAttributeBodySchema>;

// `key` and `type` are not here: they cannot be changed, so they are ignored if sent.
// The rules that need the saved type (NUMBER or CHOICE) are checked in the service.
export const updateAttributeBodySchema = z
  .object({
    name: nameSchema.openapi({ example: 'Fat %' }).optional(),
    nameHi: nameHiSchema.optional(),
    unitLabel: unitLabelSchema.optional(),
    isRequired: z.boolean({ error: 'INVALID' }).optional(),
    min: rangeNumber.nullable().optional(),
    max: rangeNumber.nullable().optional(),
    options: optionsSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean({ error: 'INVALID' }).optional(),
  })
  .refine(hasAChange, { message: 'NO_CHANGES', path: ['body'] })
  .superRefine((body, ctx) => addProblems(ctx, commonProblems(body)))
  .openapi('UpdateAttributeRequest');
export type UpdateAttributeBody = z.infer<typeof updateAttributeBodySchema>;

export const attributeResponseSchema = successResponseSchema(
  'AttributeResponse',
  z.object({ attribute: attributeSchema }),
);
