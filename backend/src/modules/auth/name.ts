import { z } from '../../docs/registry';

// One name rule for register and for "change my name", so they can never differ.
// The messages are codes. The website turns them into text.
export const nameSchema = z
  .string({ error: 'REQUIRED' })
  .trim()
  .min(2, 'TOO_SHORT')
  .max(100, 'TOO_LONG')
  .openapi({ example: 'Ramesh Kumar', minLength: 2, maxLength: 100 });

// A Hindi name: optional. An empty text or null means "no Hindi name".
export const nameHiSchema = z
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
