import { describe, expect, it } from 'vitest';
import { createTestListing } from '../../../tests/helpers/factories';
import { makeMilk, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';

const ZEROS = { DRAFT: 0, ACTIVE: 0, PARTIALLY_FULFILLED: 0, SOLD: 0, EXPIRED: 0, CANCELLED: 0 };

async function kit() {
  const milk = await makeMilk();
  return { ...milk, seller: await person() };
}

describe('GET /listings/mine/counts (UI-S6)', () => {
  it('counts the listings of my business in every status, and only mine', async () => {
    const k = await kit();
    const other = await person();
    const make = (org: string, status: 'DRAFT' | 'ACTIVE' | 'SOLD' | 'CANCELLED' | 'EXPIRED') =>
      createTestListing({ organisationId: org, commodityId: k.commodity.id, status });
    const mine = k.seller.organisation!.id;
    await make(mine, 'DRAFT');
    await make(mine, 'ACTIVE');
    await make(mine, 'ACTIVE');
    await make(mine, 'SOLD');
    await make(mine, 'EXPIRED');
    await make(other.organisation!.id, 'ACTIVE'); // not mine

    const res = await send('get', '/listings/mine/counts', k.seller.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.counts).toEqual({
      ...ZEROS,
      DRAFT: 1,
      ACTIVE: 2,
      SOLD: 1,
      EXPIRED: 1,
    });
  });

  it('gives zeros for every status to a person with no business, and to a new business', async () => {
    const none = await person(false);
    const fresh = await person();

    for (const who of [none, fresh]) {
      const res = await send('get', '/listings/mine/counts', who.auth);
      expect(res.status).toBe(200);
      expect(res.body.data.counts).toEqual(ZEROS);
    }
  });

  it('needs a login', async () => {
    const res = await send('get', '/listings/mine/counts', null);

    expect(res.status).toBe(401);
  });

  it('is not read as a listing id (it is a route of its own)', async () => {
    const k = await kit();
    const res = await send('get', '/listings/mine/counts', k.seller.auth);

    expect(res.body.data).toHaveProperty('counts');
    expect(res.body.data).not.toHaveProperty('listing');
  });

  it('is in the API docs', () => {
    const doc = buildOpenApiDocument();

    expect(doc.paths?.['/api/v1/listings/mine/counts']?.get).toBeDefined();
  });
});
