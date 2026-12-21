import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// The rate limit is off in the other tests. Here we turn it on and load a fresh app.
let app: Awaited<typeof import('../app')>['default'];

beforeAll(async () => {
  vi.stubEnv('RATE_LIMIT_ENABLED', 'true');
  vi.resetModules();
  app = (await import('../app')).default;
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('rate limit on the public marketplace', () => {
  it('lets 300 requests in 5 minutes through, then gives 429 (with Retry-After)', async () => {
    // A bad id gives 400 at once, so this is quick. The limit is counted before the check.
    for (let i = 0; i < 300; i++) {
      const res = await request(app).get('/api/v1/listings/not-an-id');
      if (res.status !== 400) throw new Error(`Request ${i + 1} gave ${res.status}`);
    }

    const res = await request(app).get('/api/v1/listings');

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('does not limit the login routes with the same counter', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ phone: '9999999999', password: 'x' });

    expect(res.status).not.toBe(429);
  });
});
