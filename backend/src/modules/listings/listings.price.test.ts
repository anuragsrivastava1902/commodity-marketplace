import { describe, expect, it } from 'vitest';
import { buildOpenApiDocument } from '../../docs/openapi';
import { createTestListing, createTestLocation } from '../../../tests/helpers/factories';
import {
  details,
  makeMilk,
  makeVillage,
  makeWheat,
  person,
  send,
} from '../../../tests/helpers/listings';

const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((l) => l.id);
const day = (n: number) => new Date(Date.UTC(2026, 0, n));

// Milk listings at the given prices, published on days 1, 2, 3 ... (so the newest is the last).
async function milkAt(...prices: Array<number | string>) {
  const { commodity } = await makeMilk();
  const seller = await person();
  const listings = [];
  for (const [i, price] of prices.entries()) {
    listings.push(
      await createTestListing({
        organisationId: seller.organisation!.id,
        commodityId: commodity.id,
        status: 'ACTIVE',
        publishedAt: day(i + 1),
        pricePerUnit: price,
      }),
    );
  }
  return { commodity, seller, listings };
}

describe('GET /listings with minPrice and maxPrice (Step 2.1)', () => {
  it('shows only the listings at or above minPrice (the number itself is included)', async () => {
    const { listings } = await milkAt(30, 40, 50, 60);

    const res = await send('get', '/listings?minPrice=40', null);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([listings[3].id, listings[2].id, listings[1].id]);
    expect(res.body.meta.total).toBe(3);
  });

  it('shows only the listings at or below maxPrice (the number itself is included)', async () => {
    const { listings } = await milkAt(30, 40, 50, 60);

    const res = await send('get', '/listings?maxPrice=50', null);

    expect(ids(res)).toEqual([listings[2].id, listings[1].id, listings[0].id]);
  });

  it('uses both ends together, and one exact price when both are the same', async () => {
    const { listings } = await milkAt(30, 40, 50, 60);

    const range = await send('get', '/listings?minPrice=40&maxPrice=50', null);
    const exact = await send('get', '/listings?minPrice=50&maxPrice=50', null);

    expect(ids(range)).toEqual([listings[2].id, listings[1].id]);
    expect(ids(exact)).toEqual([listings[2].id]);
  });

  it('gives an empty list (not an error) when nothing is in the range', async () => {
    await milkAt(30, 40);

    const res = await send('get', '/listings?minPrice=100&maxPrice=200', null);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('understands decimal prices exactly (52.5 and 52.51 are different)', async () => {
    const { listings } = await milkAt('52.50', '52.51', '52.49');

    const atLeast = await send('get', '/listings?minPrice=52.5', null);
    const atMost = await send('get', '/listings?maxPrice=52.5', null);

    expect(ids(atLeast)).toEqual([listings[1].id, listings[0].id]);
    expect(ids(atMost)).toEqual([listings[2].id, listings[0].id]);
  });

  it('allows 0 as the lowest price and keeps other filters working together', async () => {
    const { commodity } = await makeMilk();
    const wheat = await makeWheat();
    const seller = await person();
    const near = await makeVillage();
    const far = await createTestLocation({ name: 'Far Village', type: 'VILLAGE' });
    const make = (commodityId: string, locationId: string, price: number, d: number) =>
      createTestListing({
        organisationId: seller.organisation!.id,
        commodityId,
        locationId,
        status: 'ACTIVE',
        publishedAt: day(d),
        pricePerUnit: price,
      });
    const milkNear = await make(commodity.id, near.id, 50, 1);
    await make(commodity.id, far.id, 50, 2);
    await make(commodity.id, near.id, 90, 3);
    await make(wheat.commodity.id, near.id, 50, 4);

    const res = await send(
      'get',
      `/listings?commodityId=${commodity.id}&locationId=${near.id}&minPrice=0&maxPrice=60`,
      null,
    );

    expect(ids(res)).toEqual([milkNear.id]);
    expect(res.body.meta.total).toBe(1);
  });

  it('never shows a hidden listing, even when its price is in the range', async () => {
    const { commodity, seller } = await milkAt(50);
    for (const status of ['DRAFT', 'CANCELLED', 'SOLD', 'EXPIRED'] as const) {
      await createTestListing({
        organisationId: seller.organisation!.id,
        commodityId: commodity.id,
        status,
        pricePerUnit: 50,
      });
    }

    const res = await send('get', '/listings?minPrice=0&maxPrice=1000', null);

    expect(res.body.meta.total).toBe(1);
  });

  it('keeps the paging right with a price filter (total, pages, order)', async () => {
    const prices = Array.from({ length: 5 }, (_, i) => 10 + i);
    const { listings } = await milkAt(...prices, 500);

    const page1 = await send('get', '/listings?maxPrice=20&pageSize=2&page=1', null);
    const page3 = await send('get', '/listings?maxPrice=20&pageSize=2&page=3', null);

    expect(page1.body.meta).toEqual({ page: 1, pageSize: 2, total: 5 });
    expect(ids(page1)).toEqual([listings[4].id, listings[3].id]);
    expect(ids(page3)).toEqual([listings[0].id]);
  });

  it.each([
    ['a word', 'minPrice=cheap', 'minPrice', 'INVALID'],
    ['a negative number', 'minPrice=-5', 'minPrice', 'INVALID'],
    ['an empty value', 'maxPrice=', 'maxPrice', 'INVALID'],
    ['a comma', 'maxPrice=1,5', 'maxPrice', 'INVALID'],
    ['an exponent', 'maxPrice=1e3', 'maxPrice', 'INVALID'],
    ['three decimals', 'maxPrice=10.123', 'maxPrice', 'TOO_MANY_DECIMALS'],
    ['a price that is too big', 'maxPrice=99999999', 'maxPrice', 'INVALID'],
  ])('gives 400 for %s', async (_name, query, field, code) => {
    const res = await send('get', `/listings?${query}`, null);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(details(res)).toContainEqual({ field, code });
  });

  it('gives 400 when minPrice is above maxPrice, and names minPrice', async () => {
    const res = await send('get', '/listings?minPrice=70&maxPrice=40', null);

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'minPrice', code: 'MIN_ABOVE_MAX' });
  });
});

describe('Swagger for the price filter', () => {
  it('documents minPrice and maxPrice as optional numbers on GET /listings', () => {
    const op = buildOpenApiDocument().paths['/api/v1/listings']?.get;
    const params = (op?.parameters ?? []) as { name: string; required?: boolean }[];

    for (const name of ['minPrice', 'maxPrice']) {
      const found = params.find((p) => p.name === name);
      expect(found, name).toBeDefined();
      expect(found?.required, name).toBeFalsy();
    }
  });
});
