import { z } from '../../docs/registry';
import { successResponseSchema } from '../../docs/shared';

// The data that GET /api/v1/health returns. Used for the docs and in tests.
export const healthDataSchema = z
  .object({
    status: z.literal('ok'),
    uptimeSeconds: z.number().int().min(0).openapi({ example: 12 }),
    timestamp: z.string().datetime().openapi({ example: '2026-12-20T10:00:00.000Z' }),
    environment: z.enum(['development', 'test', 'production']).openapi({ example: 'development' }),
  })
  .openapi('HealthData');

export const healthResponseSchema = successResponseSchema('HealthResponse', healthDataSchema);
