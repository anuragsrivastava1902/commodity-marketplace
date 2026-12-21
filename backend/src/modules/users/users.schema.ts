import { z } from '../../docs/registry';
import {
  listResponseSchema,
  paginationQuerySchema,
  successResponseSchema,
} from '../../docs/shared';
import { nameSchema } from '../auth/name';

// Query of GET /users: the page settings and an optional search text.
export const listUsersQuerySchema = paginationQuerySchema.extend({
  search: z
    .string()
    .trim()
    .max(100, 'TOO_LONG')
    .optional()
    .openapi({ description: 'Finds users whose name contains this text.', example: 'ramesh' }),
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const adminUserSchema = z
  .object({
    id: z.string().uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' }),
    name: z.string().openapi({ example: 'Ramesh Kumar' }),
    phone: z.string().openapi({ example: '9876543210' }),
    systemRole: z.enum(['USER', 'ADMIN']).openapi({ example: 'USER' }),
    isActive: z.boolean().openapi({ example: true }),
    createdAt: z.string().datetime().openapi({ example: '2026-12-20T10:00:00.000Z' }),
  })
  .openapi('AdminUser');

export const usersListResponseSchema = listResponseSchema('UsersListResponse', adminUserSchema);

export const profileSchema = z
  .object({
    id: z.string().uuid().openapi({ example: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b' }),
    name: z.string().openapi({ example: 'Ramesh Kumar' }),
    phone: z.string().openapi({ example: '9876543210' }),
    systemRole: z.enum(['USER', 'ADMIN']).openapi({ example: 'USER' }),
    createdAt: z.string().datetime().openapi({ example: '2026-12-20T10:00:00.000Z' }),
  })
  .openapi('Profile');

export const profileResponseSchema = successResponseSchema(
  'ProfileResponse',
  z.object({ user: profileSchema }),
);

// Only the name. Any other field in the body is removed by Zod and never saved.
export const updateProfileBodySchema = z
  .object({ name: nameSchema })
  .openapi('UpdateProfileRequest');

export type UpdateProfileBody = z.infer<typeof updateProfileBodySchema>;
