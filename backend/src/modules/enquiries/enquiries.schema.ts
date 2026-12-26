import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';
import { quantitySchema } from '../listings/listingFields';
import { ENQUIRY_STATUSES } from './enquiryStatus';

const idSchema = z.uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' });

export const NOT_AN_ORDER =
  'An enquiry is NOT an order, NOT an offer and NOT a purchase. It reserves no stock, changes no quantity, has no price and creates no transaction.';

export const SOURCE_TYPES = ['SUPPLY', 'REQUIREMENT'] as const;
export const MESSAGE_MAX = 500;

export const enquiryParamsSchema = z.object({ id: idSchema });

// A text of 1 to 500 letters. An optional one may also be empty (then it is not saved).
const textSchema = (required: boolean) => {
  const base = z
    .string({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
    .trim()
    .max(MESSAGE_MAX, 'TOO_LONG');
  return required ? base.min(1, 'REQUIRED') : base;
};

export const createEnquiryBodySchema = z
  .object({
    sourceType: z
      .enum(SOURCE_TYPES, {
        error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID'),
      })
      .openapi({
        example: 'SUPPLY',
        description:
          'SUPPLY: a buyer enquires on a supply listing. REQUIREMENT: a seller enquires on a buyer requirement.',
      }),
    sourceId: z
      .uuid({ error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID') })
      .openapi({ description: 'The id of the listing or the requirement.' }),
    quantity: quantitySchema.optional().openapi({
      example: 50,
      description:
        'Optional. How much, in the unit of the commodity (more than 0, at most 3 decimals). When it is given on a supply listing, it cannot be more than the quantity available now. Leave it out to just ask ("is it available?") or to offer without an amount.',
    }),
    message: textSchema(false).optional().openapi({
      example: 'Can you deliver on Monday?',
      description: 'Optional, at most 500 letters.',
    }),
  })
  .openapi('CreateEnquiryRequest');

export type CreateEnquiryBody = z.infer<typeof createEnquiryBodySchema>;

export const respondBodySchema = z
  .object({ response: textSchema(true).openapi({ example: 'Yes, I can deliver on Monday.' }) })
  .openapi('RespondEnquiryRequest');

export type RespondBody = z.infer<typeof respondBodySchema>;

export const listEnquiriesQuerySchema = paginationQuerySchema.extend({
  box: z
    .enum(['sent', 'received'], {
      error: (issue) => (issue.input === undefined ? 'REQUIRED' : 'INVALID'),
    })
    .openapi({
      example: 'received',
      description:
        'sent: enquiries I sent. received: enquiries sent to my business (empty for a person with no business).',
    }),
  status: z
    .enum(ENQUIRY_STATUSES, { error: 'INVALID' })
    .optional()
    .openapi({ example: 'PENDING', description: 'Only enquiries with this status.' }),
});

export type ListEnquiriesQuery = z.infer<typeof listEnquiriesQuerySchema>;

const partySchema = z.object({
  businessName: z.string().nullable().openapi({ example: 'Shree Dairy' }),
  personName: z.string().nullable().openapi({
    example: 'Ramesh Kumar',
    description: 'The person who sent it. Only on the sender. null on the receiver.',
  }),
  phone: z.string().openapi({
    example: '9876543210',
    description: 'The business phone when there is a business, else the login phone of the person.',
  }),
});

export const enquirySchema = z
  .object({
    id: idSchema,
    sourceType: z.enum(SOURCE_TYPES).openapi({ example: 'SUPPLY' }),
    listingId: idSchema.nullable(),
    requirementId: idSchema.nullable(),
    status: z.enum(ENQUIRY_STATUSES).openapi({ example: 'PENDING' }),
    quantity: z.number().nullable().openapi({
      example: 50,
      description: 'null when the person did not say how much.',
    }),
    message: z.string().nullable(),
    response: z.string().nullable(),
    respondedAt: z.string().datetime().nullable(),
    closedAt: z.string().datetime().nullable(),
    createdAt: z.string().datetime().openapi({ example: '2026-12-26T10:00:00.000Z' }),
    updatedAt: z.string().datetime(),
    snapshot: z
      .object({
        commodity: z.object({
          id: idSchema,
          code: z.string().nullable().openapi({
            example: 'MILK',
            description: 'For the icon. null for an enquiry sent before it was saved.',
          }),
          name: z.string(),
          nameHi: z.string().nullable(),
        }),
        unit: z.object({ name: z.string(), nameHi: z.string().nullable(), symbol: z.string() }),
        pricePerUnit: z.number().nullable(),
        place: z.array(
          z.object({ name: z.string(), nameHi: z.string().nullable(), type: z.string() }),
        ),
      })
      .openapi({ description: 'What it was about when it was sent. It never changes.' }),
    sender: partySchema,
    receiver: partySchema,
    myRole: z.enum(['SENDER', 'RECEIVER']).openapi({ example: 'RECEIVER' }),
    sourceOpen: z.boolean().openapi({
      description:
        'Is the listing or the requirement still open now? (Live. The history stays either way.)',
    }),
  })
  .openapi('Enquiry');

export const enquiryResponseSchema = successResponseSchema(
  'EnquiryResponse',
  z.object({ enquiry: enquirySchema }),
);
export const enquiriesListResponseSchema = listResponseSchema(
  'EnquiriesListResponse',
  enquirySchema,
);
export const attentionItemSchema = z
  .object({
    id: idSchema,
    reason: z.enum(['NEEDS_REPLY', 'HAS_REPLY']).openapi({
      example: 'NEEDS_REPLY',
      description:
        'NEEDS_REPLY: an enquiry sent to my business that waits for my reply. HAS_REPLY: a reply to my enquiry that I have not opened yet.',
    }),
    sourceType: z.enum(SOURCE_TYPES).openapi({
      example: 'SUPPLY',
      description:
        'SUPPLY: about a supply listing (the buyer asked). REQUIREMENT: about a buyer requirement (the seller offers).',
    }),
    at: z.string().datetime().openapi({
      description:
        'When it happened: when it was sent (NEEDS_REPLY) or when it was answered (HAS_REPLY).',
    }),
    quantity: z.number().nullable().openapi({ example: 20, description: 'null when not said.' }),
    commodity: z.object({ name: z.string(), nameHi: z.string().nullable() }),
    unit: z.object({ name: z.string(), nameHi: z.string().nullable(), symbol: z.string() }),
    otherName: z.string().openapi({
      example: 'City Sweets',
      description: 'The other side: the sender (NEEDS_REPLY) or the receiver business (HAS_REPLY).',
    }),
  })
  .openapi('EnquiryAttentionItem');

export const attentionResponseSchema = successResponseSchema(
  'EnquiryAttentionResponse',
  z.object({
    total: z
      .number()
      .int()
      .openapi({ example: 4, description: 'All that need me, not only the rows.' }),
    needsReply: z.number().int().openapi({ example: 3 }),
    newReplies: z.number().int().openapi({ example: 1 }),
    items: z.array(attentionItemSchema).openapi({
      description: 'At most 3, newest event first. No phone and no message text.',
    }),
  }),
);
