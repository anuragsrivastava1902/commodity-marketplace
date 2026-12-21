import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { nameSchema } from '../auth/name';
import { phoneSchema } from '../auth/phone';

export const BUSINESS_TYPES = [
  'FARMER',
  'COLLECTION_CENTRE',
  'TRADER',
  'WHOLESALER',
  'DAIRY',
  'PROCESSING_COMPANY',
] as const;

// A missing field is "REQUIRED"; a wrong one is "INVALID". The website shows the text.
const missingOrInvalid = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'REQUIRED' : 'INVALID';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const businessTypeSchema = z.enum(BUSINESS_TYPES, { error: missingOrInvalid }).openapi({
  description: 'Only a label. It does not limit what the business can buy or sell.',
  example: 'COLLECTION_CENTRE',
});

// Body of POST /organisations.
export const createOrganisationBodySchema = z
  .object({
    name: nameSchema.openapi({ example: 'Shree Ram Dairy' }),
    businessType: businessTypeSchema,
    phone: phoneSchema,
    locationId: z
      .uuid({ error: missingOrInvalid })
      .openapi({ description: 'The id of a village (a gram panchayat) that is switched on.' }),
  })
  .openapi('CreateOrganisationRequest');

export type CreateOrganisationBody = z.infer<typeof createOrganisationBodySchema>;

export const organisationParamsSchema = z.object({ id: idSchema });

// Body of PUT /organisations/:id. Any other field (id, dates, myRole...) is ignored.
export const updateOrganisationBodySchema = z
  .object({
    name: nameSchema.openapi({ example: 'Shree Ram Dairy' }).optional(),
    businessType: businessTypeSchema.optional(),
    phone: phoneSchema.optional(),
    locationId: z
      .uuid({ error: 'INVALID' })
      .optional()
      .openapi({ description: 'The id of a village (a gram panchayat) that is switched on.' }),
    isActive: z.boolean({ error: 'INVALID' }).optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: 'NO_CHANGES',
    path: ['body'],
  })
  .openapi('UpdateOrganisationRequest');

export type UpdateOrganisationBody = z.infer<typeof updateOrganisationBodySchema>;

const pathItemSchema = z
  .object({
    id: idSchema,
    name: z.string().openapi({ example: 'Rudauli' }),
    nameHi: z.string().nullable().openapi({ example: 'रुदौली' }),
    type: z.enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE']).openapi({ example: 'BLOCK' }),
  })
  .openapi('OrganisationLocationPathItem');

export const organisationSchema = z
  .object({
    id: idSchema,
    name: z.string().openapi({ example: 'Shree Ram Dairy' }),
    businessType: businessTypeSchema,
    phone: z.string().openapi({ example: '9876543210' }),
    isActive: z.boolean().openapi({ example: true }),
    myRole: z.enum(['OWNER', 'MEMBER']).openapi({ example: 'OWNER' }),
    createdAt: z.string().openapi({ example: '2026-12-21T10:00:00.000Z' }),
    location: pathItemSchema.extend({
      path: z
        .array(pathItemSchema)
        .openapi({ description: 'From the state down to the village (the village is the last).' }),
    }),
  })
  .openapi('Organisation');

export const createdOrganisationResponseSchema = successResponseSchema(
  'CreatedOrganisationResponse',
  z.object({ organisation: organisationSchema }),
);

export const myOrganisationResponseSchema = successResponseSchema(
  'MyOrganisationResponse',
  z.object({
    organisation: organisationSchema
      .nullable()
      .openapi({ description: 'null when the person has not set up a business yet.' }),
  }),
);
