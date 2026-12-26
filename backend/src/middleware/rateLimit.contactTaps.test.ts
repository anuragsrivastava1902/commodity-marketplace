import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createTestListing } from '../../tests/helpers/factories';
import { authFor, makeMilk, person } from '../../tests/helpers/listings';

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

describe('rate limit on contact taps', () => {
  it('lets 60 taps in an hour through, gives 429 on the 61st, and counts each person alone', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });
    const me = await person(false);
    const other = await person(false);
    const send = (auth: string) =>
      request(app)
        .post('/api/v1/contact-taps')
        .set('Authorization', auth)
        .send({ type: 'LISTING', id: listing.id });

    for (let i = 1; i <= 60; i++) {
      expect((await send(me.auth)).status, `tap ${i}`).toBe(200);
    }
    const blocked = await send(me.auth);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect((await send(authFor(other.user.id))).status).toBe(200);
  });
});
