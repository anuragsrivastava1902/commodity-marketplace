import type { ZodType } from 'zod';
import { registry, z } from './registry';

// ---------- Standard response shapes (same as src/utils/response.ts) ----------

export const paginationMetaSchema = registry.register(
  'PaginationMeta',
  z.object({
    page: z.number().int().min(1).openapi({ example: 1 }),
    pageSize: z.number().int().min(1).openapi({ example: 20 }),
    total: z.number().int().min(0).openapi({ example: 134 }),
  }),
);

export const errorResponseSchema = registry.register(
  'ErrorResponse',
  z.object({
    success: z.literal(false),
    error: z.object({
      code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
      message: z.string().openapi({ example: 'Quantity must be more than 0' }),
      details: z.array(z.unknown()).openapi({ example: [] }),
    }),
  }),
);

// Wraps data in the standard success shape: { success: true, data }.
export function successResponseSchema<T extends ZodType>(name: string, data: T) {
  return z.object({ success: z.literal(true), data }).openapi(name);
}

// Wraps a list in the standard success shape: { success: true, data: [...], meta }.
export function listResponseSchema<T extends ZodType>(name: string, item: T) {
  return z
    .object({ success: z.literal(true), data: z.array(item), meta: paginationMetaSchema })
    .openapi(name);
}

// Query settings for every list endpoint.
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1).openapi({ example: 1 }),
  pageSize: z.coerce.number().int().min(1).max(100).default(20).openapi({ example: 20 }),
});

// ---------- Ready-made error responses ----------

const errorContent = {
  'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } },
};

const sharedErrors = {
  ValidationError: [400, 'The request is not valid (wrong or missing values)'],
  Unauthorized: [401, 'You are not logged in, or the login has expired'],
  Forbidden: [403, 'You are logged in but not allowed to do this'],
  NotFound: [404, 'The item or the URL was not found'],
  Conflict: [409, 'This conflicts with existing data (for example the phone is already used)'],
  TooManyRequests: [429, 'Too many requests. Please wait and try again'],
  InternalError: [500, 'Something went wrong on the server'],
} as const;

type SharedErrorName = keyof typeof sharedErrors;

for (const [name, [, description]] of Object.entries(sharedErrors)) {
  registry.registerComponent('responses', name, { description, content: errorContent });
}

// Use inside `responses` of an endpoint, for example: { 404: errorRef('NotFound') }.
export function errorRef(name: SharedErrorName) {
  return { $ref: `#/components/responses/${name}` };
}

// ---------- Login (not used by any endpoint yet, later steps need it) ----------

export const bearerAuth = registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Log in with POST /api/v1/auth/login, then send the token here.',
});
