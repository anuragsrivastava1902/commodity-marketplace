import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { authFor, person } from '../../tests/helpers/listings';

const webpush = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(async () => ({ statusCode: 201 })),
  generateVAPIDKeys: vi.fn(),
}));
vi.mock('web-push', () => ({ default: webpush }));

// The rate limit is off in the other tests. Here we turn it on (and push) and load a fresh app.
let app: Awaited<typeof import('../app')>['default'];

beforeAll(async () => {
  vi.stubEnv('RATE_LIMIT_ENABLED', 'true');
  vi.stubEnv('VAPID_PUBLIC_KEY', 'A'.repeat(87));
  vi.stubEnv('VAPID_PRIVATE_KEY', 'B'.repeat(43));
  vi.stubEnv('VAPID_SUBJECT', 'mailto:alerts@example.com');
  vi.resetModules();
  app = (await import('../app')).default;
});

afterAll(() => {
  vi.unstubAllEnvs();
});

const device = (n: number) => ({
  endpoint: `https://push.example.com/d/${n}`,
  keys: { p256dh: 'abc', auth: 'abc' },
  language: 'en',
});

describe('rate limit on push alerts', () => {
  it('lets 20 subscribe calls in an hour through, gives 429 on the 21st, and counts each person alone', async () => {
    const me = await person(false);
    const other = await person(false);
    const post = (auth: string, n: number) =>
      request(app).post('/api/v1/push/subscriptions').set('Authorization', auth).send(device(n));

    for (let i = 1; i <= 20; i++) {
      expect((await post(me.auth, i)).status, `call ${i}`).toBe(200);
    }
    const blocked = await post(me.auth, 21);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect((await post(authFor(other.user.id), 99)).status).toBe(200);
  });

  it('lets 3 test alerts in an hour through and gives 429 on the 4th', async () => {
    const me = await person(false);
    await request(app)
      .post('/api/v1/push/subscriptions')
      .set('Authorization', me.auth)
      .send(device(500));
    const test = () => request(app).post('/api/v1/push/test').set('Authorization', me.auth);

    for (let i = 1; i <= 3; i++) {
      expect((await test()).status, `test ${i}`).toBe(200);
    }

    expect((await test()).status).toBe(429);
  });
});
