import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { businessTypeSchema } from '../organisations/organisations.schema';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const sellerParamsSchema = z.object({ id: idSchema });

const pathItemSchema = z.object({
  id: idSchema,
  name: z.string().openapi({ example: 'Rudauli' }),
  nameHi: z.string().nullable().openapi({ example: 'रुदौली' }),
  type: z.enum(['STATE', 'DISTRICT', 'BLOCK', 'VILLAGE']).openapi({ example: 'VILLAGE' }),
});

// One seller as a stranger may see it. No user id, no members, no history.
export const sellerSchema = z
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
    memberSince: z.string().openapi({
      example: '2026-12-21T10:00:00.000Z',
      description: 'When the business was set up. The website shows the month and the year.',
    }),
    openListingsCount: z.number().int().openapi({
      example: 3,
      description:
        'How many of its listings are open for sale now (the same rule as the marketplace).',
    }),
    isMine: z.boolean().openapi({
      description: 'True when this is the business of the person who asks.',
    }),
  })
  .openapi('Seller');

export const sellerResponseSchema = successResponseSchema(
  'SellerResponse',
  z.object({ seller: sellerSchema }),
);
