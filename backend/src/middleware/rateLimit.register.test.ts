import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

// In its own file, so no other test counts against the register limit (it is per IP).
let app: Awaited<typeof import('../app')>['default'];

beforeAll(async () => {
  vi.stubEnv('RATE_LIMIT_ENABLED', 'true');
  vi.resetModules();
  app = (await import('../app')).default;
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('rate limit on register', () => {
  it('lets 20 accounts per hour through, then gives 429', async () => {
    for (let i = 1; i <= 20; i++) {
      const phone = `97${String(i).padStart(8, '0')}`;
      const res = await request(app)
        .post('/api/v1/auth/register')
        .send({ name: 'Test User', phone, password: 'milk1234' });
      expect(res.status, `account ${i}`).toBe(201);
    }

    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ name: 'Test User', phone: '9799999999', password: 'milk1234' });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(res.headers['retry-after']).toBeDefined();
  });
});
