import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import app from './app';
import { env } from './config/env';

describe('errors', () => {
  it('returns the standard 404 for an unknown URL', async () => {
    const res = await request(app).get('/something-unknown');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 INVALID_JSON for a broken JSON body', async () => {
    const res = await request(app)
      .post('/api/v1/anything')
      .set('Content-Type', 'application/json')
      .send('{bad json');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('returns 413 PAYLOAD_TOO_LARGE for a body over 100kb', async () => {
    const res = await request(app)
      .post('/api/v1/anything')
      .send({ text: 'x'.repeat(200_000) });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('security settings', () => {
  it('sends security headers and hides X-Powered-By', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('allows the frontend origin (CORS)', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', env.CORS_ORIGIN);

    expect(res.headers['access-control-allow-origin']).toBe(env.CORS_ORIGIN);
  });

  it('allows every address in a list of origins, and only those', async () => {
    vi.stubEnv('CORS_ORIGIN', 'https://old.example, https://new.example/');
    vi.resetModules();
    const { default: appWithList } = await import('./app');

    for (const origin of ['https://old.example', 'https://new.example']) {
      const res = await request(appWithList).get('/api/v1/health').set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
    }
    const other = await request(appWithList)
      .get('/api/v1/health')
      .set('Origin', 'https://third.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
    vi.unstubAllEnvs();
  });

  it('does not allow other origins (CORS)', async () => {
    const res = await request(app).get('/api/v1/health').set('Origin', 'http://evil.example');

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
