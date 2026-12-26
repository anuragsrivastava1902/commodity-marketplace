import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';
import { isRealDay } from '../listings/availableUntil';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const TAP_SOURCES = ['LISTING', 'REQUIREMENT', 'SELLER'] as const;

const typeSchema = z
  .enum(TAP_SOURCES, { error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
  .openapi({
    example: 'LISTING',
    description:
      'LISTING (a supply listing), REQUIREMENT (a buyer requirement) or SELLER (a business page).',
  });

const sourceIdSchema = z
  .uuid({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
  .openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

// Body of POST /contact-taps.
export const createTapBodySchema = z
  .object({ type: typeSchema, id: sourceIdSchema })
  .openapi('CreateContactTapRequest');

export type CreateTapBody = z.infer<typeof createTapBodySchema>;

export const tapCreatedResponseSchema = successResponseSchema(
  'ContactTapCreatedResponse',
  z.object({
    counted: z.boolean().openapi({
      description:
        'false when the same person tapped the same number in the last 10 minutes, or it is their own.',
      example: true,
    }),
  }),
);

// Query of GET /contact-taps/count (the owner of the source only).
export const tapCountQuerySchema = z.object({ type: typeSchema, id: sourceIdSchema });
export type TapCountQuery = z.infer<typeof tapCountQuerySchema>;

export const tapCountResponseSchema = successResponseSchema(
  'ContactTapCountResponse',
  z.object({ count: z.number().int().openapi({ example: 12 }) }),
);

const daySchema = z
  .string({ error: 'INVALID' })
  .refine(isRealDay, 'INVALID')
  .optional()
  .openapi({ example: '2026-12-26', description: 'A day, YYYY-MM-DD (India time).' });

// Query of GET /contact-taps (admin only).
export const listTapsQuerySchema = paginationQuerySchema.extend({
  type: z.enum(TAP_SOURCES, { error: 'INVALID' }).optional().openapi({ example: 'LISTING' }),
  from: daySchema.openapi({ description: 'First day (included), YYYY-MM-DD, India time.' }),
  to: daySchema.openapi({ description: 'Last day (included), YYYY-MM-DD, India time.' }),
});
export type ListTapsQuery = z.infer<typeof listTapsQuerySchema>;

export const adminTapSchema = z
  .object({
    id: idSchema,
    type: z.enum(TAP_SOURCES).openapi({ example: 'LISTING' }),
    createdAt: z.string().datetime().openapi({ example: '2026-12-26T10:00:00.000Z' }),
    user: z.object({
      id: idSchema,
      name: z.string().openapi({ example: 'Ramesh Kumar' }),
      phone: z.string().openapi({ example: '9876543210' }),
    }),
    sourceId: idSchema,
    commodity: z
      .object({ name: z.string(), nameHi: z.string().nullable() })
      .nullable()
      .openapi({ description: 'The commodity. null for a seller page.' }),
    business: z.object({ id: idSchema, name: z.string().openapi({ example: 'Shree Dairy' }) }),
  })
  .openapi('AdminContactTap');

export const tapsListResponseSchema = listResponseSchema('ContactTapsListResponse', adminTapSchema);
