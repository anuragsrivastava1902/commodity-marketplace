import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';
import { validatePasswordStrength } from './password';
import { phoneSchema } from './phone';

// The messages (TOO_SHORT, REQUIRED, ...) are codes. The website turns them into text.
export const registerBodySchema = z
  .object({
    name: z
      .string({ error: 'REQUIRED' })
      .trim()
      .min(2, 'TOO_SHORT')
      .max(100, 'TOO_LONG')
      .openapi({ example: 'Ramesh Kumar' }),
    phone: phoneSchema,
    password: z
      .string({ error: 'REQUIRED' })
      .superRefine((value, ctx) => {
        for (const problem of validatePasswordStrength(value)) {
          ctx.addIssue({ code: 'custom', message: problem });
        }
      })
      .openapi({
        description: '8 to 72 characters, with at least 1 letter and 1 number.',
        example: 'milk1234',
        minLength: 8,
        maxLength: 72,
      }),
  })
  .openapi('RegisterRequest');

export type RegisterBody = z.infer<typeof registerBodySchema>;

// The user as we show it to the outside. It never has the password.
export const publicUserSchema = z
  .object({
    id: z.string().uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' }),
    name: z.string().openapi({ example: 'Ramesh Kumar' }),
    phone: z.string().openapi({ example: '9876543210' }),
    systemRole: z.enum(['USER', 'ADMIN']).openapi({ example: 'USER' }),
  })
  .openapi('PublicUser');

export const authResultSchema = z
  .object({
    user: publicUserSchema,
    accessToken: z.string().openapi({ description: 'Send as "Authorization: Bearer <token>"' }),
  })
  .openapi('AuthResult');

export const authResponseSchema = successResponseSchema('AuthResponse', authResultSchema);
