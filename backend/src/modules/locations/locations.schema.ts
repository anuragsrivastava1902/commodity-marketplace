import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { nameSchema } from '../auth/name';

const locationTypeSchema = z
  .enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE'])
  .openapi({ example: 'VILLAGE', description: 'A "village" is a gram panchayat.' });

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

// Query of GET /locations. An empty `parentId` means "no parent" (the states).
export const listLocationsQuerySchema = z.object({
  parentId: z
    .union([z.literal('').transform(() => undefined), idSchema])
    .optional()
    .openapi({
      description: 'The place whose children you want. Leave out to get the states.',
      type: 'string',
      format: 'uuid',
    }),
  includeInactive: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true')
    .openapi({
      type: 'string',
      enum: ['true', 'false'],
      description: 'Admin only: also show places that are switched off. Ignored for other users.',
    }),
});

export type ListLocationsQuery = z.infer<typeof listLocationsQuerySchema>;

export const locationParamsSchema = z.object({ id: idSchema });

export const locationSchema = z
  .object({
    id: idSchema,
    name: z.string().openapi({ example: 'Rudauli' }),
    nameHi: z.string().nullable().openapi({ example: 'रुदौली' }),
    type: locationTypeSchema,
    parentId: idSchema.nullable(),
    isActive: z.boolean().openapi({ example: true }),
  })
  .openapi('Location');

export const pathItemSchema = z
  .object({
    id: idSchema,
    name: z.string().openapi({ example: 'Uttar Pradesh' }),
    nameHi: z.string().nullable().openapi({ example: 'उत्तर प्रदेश' }),
    type: locationTypeSchema,
  })
  .openapi('LocationPathItem');

export const locationsListResponseSchema = successResponseSchema(
  'LocationsListResponse',
  z.array(locationSchema),
);

export const locationResponseSchema = successResponseSchema(
  'LocationResponse',
  z.object({
    location: locationSchema,
    path: z
      .array(pathItemSchema)
      .openapi({ description: 'From the state down to this place (this place is the last item).' }),
  }),
);

// The same rule as every name (trimmed, 2 to 100 characters), with an example for a place.
const placeNameSchema = nameSchema.openapi({ example: 'Rudauli' });

// A Hindi name: optional. An empty text or null means "no Hindi name".
const nameHiSchema = z
  .string({ error: 'INVALID' })
  .trim()
  .max(100, 'TOO_LONG')
  .nullable()
  .transform((value) => (value ? value : null))
  .openapi({
    description: 'Hindi name. null or an empty text removes it.',
    example: 'रुदौली',
    maxLength: 100,
  });

// Body of POST /locations. `type` and `parentId` are set here and cannot be changed later.
export const createLocationBodySchema = z
  .object({
    name: placeNameSchema,
    nameHi: nameHiSchema.optional(),
    type: z.enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE'], { error: 'INVALID' }).openapi({
      description:
        'STATE has no parent. DISTRICT goes under a STATE, BLOCK under a DISTRICT, VILLAGE under a BLOCK.',
    }),
    parentId: idSchema
      .nullable()
      .optional()
      .openapi({ description: 'The id of the parent place. Leave out for a STATE.' }),
  })
  .openapi('CreateLocationRequest');

export type CreateLocationBody = z.infer<typeof createLocationBodySchema>;

// Body of PUT /locations/:id. Any other field (type, parentId, code, id) is ignored.
export const updateLocationBodySchema = z
  .object({
    name: placeNameSchema.optional(),
    nameHi: nameHiSchema.optional(),
    isActive: z.boolean({ error: 'INVALID' }).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'NO_CHANGES',
    path: ['body'],
  })
  .openapi('UpdateLocationRequest');

export type UpdateLocationBody = z.infer<typeof updateLocationBodySchema>;

export const createdLocationResponseSchema = successResponseSchema(
  'CreatedLocationResponse',
  z.object({ location: locationSchema }),
);
