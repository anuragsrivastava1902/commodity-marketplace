import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createTestUser } from '../../tests/helpers/factories';
import { signAccessToken } from '../modules/auth/token';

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

function send(token: string) {
  return request(app)
    .post('/api/v1/feedback')
    .set('Authorization', `Bearer ${token}`)
    .send({ category: 'IDEA', message: 'Hello' });
}

describe('rate limit on feedback', () => {
  it('lets 10 messages in an hour through, gives 429 on the 11th, and counts each person alone', async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    const token = signAccessToken(user.id);

    for (let i = 1; i <= 10; i++) {
      expect((await send(token)).status, `message ${i}`).toBe(201);
    }
    const blocked = await send(token);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    // Another person from the same IP is not blocked.
    expect((await send(signAccessToken(other.id))).status).toBe(201);
  });
});
