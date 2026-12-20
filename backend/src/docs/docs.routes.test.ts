import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../app';

describe('API documentation page', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('serves the OpenAPI document as JSON', async () => {
    const res = await request(app).get('/api/docs.json');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/json');
    expect(res.body.openapi).toMatch(/^3\./);
  });

  it('serves the Swagger page as HTML', async () => {
    const res = await request(app).get('/api/docs/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('swagger-ui');
  });

  it('is switched off when DOCS_ENABLED=false', async () => {
    vi.stubEnv('DOCS_ENABLED', 'false');
    vi.resetModules();
    const { default: appWithoutDocs } = await import('../app');

    const json = await request(appWithoutDocs).get('/api/docs.json');
    const page = await request(appWithoutDocs).get('/api/docs/');

    expect(json.status).toBe(404);
    expect(json.body.error.code).toBe('NOT_FOUND');
    expect(page.status).toBe(404);
  });

  it('does not loosen the security headers of other URLs', async () => {
    const health = await request(app).get('/api/v1/health');
    const docs = await request(app).get('/api/docs/');

    expect(health.headers['content-security-policy']).toContain('upgrade-insecure-requests');
    expect(health.headers['content-security-policy']).not.toContain("'unsafe-inline'; ");
    expect(health.headers['content-security-policy']).toContain("script-src 'self';");
    expect(docs.headers['content-security-policy']).toContain("'unsafe-inline'");
  });
});
