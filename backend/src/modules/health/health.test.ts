import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { buildOpenApiDocument } from '../../docs/openapi';
import { healthResponseSchema } from './health.schema';

describe('GET /api/v1/health', () => {
  it('returns the standard success response', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('tells which environment it runs in', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.body.data.environment).toBe('test');
  });

  it('is documented in the OpenAPI document', () => {
    const doc = buildOpenApiDocument();

    const operation = doc.paths['/api/v1/health']?.get;
    expect(operation).toBeDefined();
    expect(operation?.tags).toContain('Health');
    expect(operation?.responses).toHaveProperty('200');
  });

  it('matches the documented shape', async () => {
    const res = await request(app).get('/api/v1/health');

    // If the real response and the docs ever differ, this fails and shows the difference.
    const result = healthResponseSchema.safeParse(res.body);
    expect(result.error?.issues ?? []).toEqual([]);
  });
});
