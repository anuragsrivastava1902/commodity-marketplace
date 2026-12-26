import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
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

describe('rate limit on enquiries', () => {
  it('lets 10 enquiries in an hour through, gives 429 on the 11th, and counts each person alone', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const me = await person(false);
    const other = await person(false);
    const listings = [];
    for (let i = 0; i < 11; i++) {
      listings.push(
        await createTestListing({
          organisationId: seller.organisation!.id,
          commodityId: commodity.id,
          status: 'ACTIVE',
          publishedAt: new Date(),
        }),
      );
    }
    const send = (auth: string, id: string) =>
      request(app)
        .post('/api/v1/enquiries')
        .set('Authorization', auth)
        .send({ sourceType: 'SUPPLY', sourceId: id, quantity: 1 });

    for (let i = 0; i < 10; i++) {
      expect((await send(me.auth, listings[i].id)).status, `enquiry ${i + 1}`).toBe(201);
    }
    const blocked = await send(me.auth, listings[10].id);

    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect((await send(authFor(other.user.id), listings[10].id)).status).toBe(201);
  });
});
