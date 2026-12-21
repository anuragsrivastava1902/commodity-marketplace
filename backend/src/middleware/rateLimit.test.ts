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

function login(phone: string, password: string) {
  return request(app).post('/api/v1/auth/login').send({ phone, password });
}

async function registerUser(phone: string) {
  await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Test User', phone, password: 'milk1234' });
}

describe('rate limit on login', () => {
  it('lets 10 wrong tries through, then gives 429 on the 11th', async () => {
    await registerUser('9111111111');

    for (let i = 1; i <= 10; i++) {
      expect((await login('9111111111', 'wrong1234')).status, `try ${i}`).toBe(401);
    }
    const res = await login('9111111111', 'wrong1234');

    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'TOO_MANY_REQUESTS', details: [] },
    });
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(res.headers['retry-after'])).toBeLessThanOrEqual(15 * 60);
  });

  it('also blocks the RIGHT password while the limit is reached', async () => {
    await registerUser('9222222222');
    for (let i = 0; i < 10; i++) await login('9222222222', 'wrong1234');

    const res = await login('9222222222', 'milk1234');

    expect(res.status).toBe(429);
  });

  it('counts each phone number separately, even from the same IP', async () => {
    await registerUser('9333333333');
    await registerUser('9444444444');
    for (let i = 0; i < 10; i++) await login('9333333333', 'wrong1234');
    expect((await login('9333333333', 'wrong1234')).status).toBe(429);

    const other = await login('9444444444', 'milk1234');

    expect(other.status).toBe(200);
  });

  it('does not count successful logins', async () => {
    await registerUser('9555555555');

    for (let i = 1; i <= 12; i++) {
      expect((await login('9555555555', 'milk1234')).status, `login ${i}`).toBe(200);
    }
  });

  it('counts a phone in a wrong format only as the same text, and does not crash', async () => {
    for (let i = 0; i < 11; i++) {
      const res = await login('+919666666666', 'milk1234');
      expect([400, 429]).toContain(res.status);
    }
  });
});

describe('rate limit does not touch other endpoints', () => {
  it('never limits the health check', async () => {
    for (let i = 0; i < 30; i++) {
      expect((await request(app).get('/api/v1/health')).status).toBe(200);
    }
  });
});

describe('rate limit switch', () => {
  it('is off in the normal tests (RATE_LIMIT_ENABLED=false)', async () => {
    vi.stubEnv('RATE_LIMIT_ENABLED', 'false');
    vi.resetModules();
    const { default: freshApp } = await import('../app');

    for (let i = 0; i < 12; i++) {
      const res = await request(freshApp)
        .post('/api/v1/auth/login')
        .send({ phone: '9888888888', password: 'wrong1234' });
      expect(res.status).toBe(401);
    }
  });
});
