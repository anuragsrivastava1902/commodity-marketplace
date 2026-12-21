import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';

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
