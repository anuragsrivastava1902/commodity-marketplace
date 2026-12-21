import { z } from '../../docs/registry';
import { decimalPlaces } from './decimals';

// The plain fields of a listing: quantity, price and description. The messages are CODES that
// the website turns into text, like in the other modules.
const missingOrInvalid = (issue: { input?: unknown }) =>
  issue.input === undefined ? 'REQUIRED' : 'INVALID';

// Quantity in the unit of the commodity: more than 0, at most 3 decimals (12.5 L is fine).
export const quantitySchema = z
  .number({ error: missingOrInvalid })
  .gt(0, 'TOO_LOW')
  .max(999_999_999, 'TOO_HIGH')
  .refine((value) => decimalPlaces(value) <= 3, 'TOO_MANY_DECIMALS')
  .openapi({
    example: 500,
    description: 'How much is for sale, in the unit of the commodity. At most 3 decimals.',
  });

// Price for ONE unit of the commodity: more than 0, at most 2 decimals (₹49.99).
export const priceSchema = z
  .number({ error: missingOrInvalid })
  .gt(0, 'TOO_LOW')
  .max(9_999_999, 'TOO_HIGH')
  .refine((value) => decimalPlaces(value) <= 2, 'TOO_MANY_DECIMALS')
  .openapi({
    example: 50,
    description: 'Price for one unit of the commodity. At most 2 decimals.',
  });

// A short note. Empty or null means "no description".
export const descriptionSchema = z
  .string({ error: 'INVALID' })
  .trim()
  .max(500, 'TOO_LONG')
  .nullable()
  .transform((value) => (value ? value : null))
  .openapi({
    example: 'Fresh milk, collected every morning.',
    maxLength: 500,
    description: 'Optional. null or an empty text removes it.',
  });
