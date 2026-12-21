import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';

import {
  details,
  makeMilk,
  makeVillage,
  makeWheat,
  NO_ID,
  person,
  send,
} from '../../../tests/helpers/listings';
import { listingSchema } from './listings.schema';

// Saves a listing for a business straight in the database, with a chosen time.
async function saved(
  organisationId: string,
  commodityId: string,
  createdAt: Date,
  status: 'DRAFT' | 'ACTIVE' | 'CANCELLED' = 'DRAFT',
  locationId?: string,
) {
  const organisation = await prisma.organisation.findUniqueOrThrow({
    where: { id: organisationId },
  });
  return prisma.listing.create({
    data: {
      organisationId,
      commodityId,
      locationId: locationId ?? organisation.locationId,
      quantityTotal: 10,
      quantityAvailable: 10,
      pricePerUnit: 5,
      status,
      createdAt,
    },
  });
}

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((l) => l.id);

describe('GET /listings/mine', () => {
  it('gives 401 without a login', async () => {
    expect((await send('get', '/listings/mine', null)).status).toBe(401);
  });

  it('gives an empty list (not an error) to a person with no business', async () => {
    const nobody = await person(false);

    const res = await send('get', '/listings/mine', nobody.auth);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 0 });
  });

  it('shows newest first, and only the listings of MY business', async () => {
    const { commodity } = await makeMilk();
    const mine = await person();
    const other = await person();
    const a = await saved(mine.organisation!.id, commodity.id, day(1));
    const b = await saved(mine.organisation!.id, commodity.id, day(3));
    const c = await saved(mine.organisation!.id, commodity.id, day(2));
    await saved(other.organisation!.id, commodity.id, day(4));

    const res = await send('get', '/listings/mine', mine.auth);

    expect(ids(res)).toEqual([b.id, c.id, a.id]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 3 });
    const theirs = await send('get', '/listings/mine', other.auth);
    expect(theirs.body.data).toHaveLength(1);
  });

  it('keeps a stable order when two listings have the same time', async () => {
    const { commodity } = await makeMilk();
    const mine = await person();
    const a = await saved(mine.organisation!.id, commodity.id, day(1));
    const b = await saved(mine.organisation!.id, commodity.id, day(1));

    const res = await send('get', '/listings/mine', mine.auth);

    expect(ids(res)).toEqual([b.id, a.id].sort().reverse());
  });

  it('has pages: page size, page number, total, and a page past the end is empty', async () => {
    const { commodity } = await makeMilk();
    const mine = await person();
    const made = [];
    for (let i = 1; i <= 5; i += 1)
      made.push(await saved(mine.organisation!.id, commodity.id, day(i)));
    const newestFirst = made.map((l) => l.id).reverse();

    const first = await send('get', '/listings/mine?page=1&pageSize=2', mine.auth);
    const third = await send('get', '/listings/mine?page=3&pageSize=2', mine.auth);
    const past = await send('get', '/listings/mine?page=4&pageSize=2', mine.auth);

    expect(ids(first)).toEqual(newestFirst.slice(0, 2));
    expect(ids(third)).toEqual(newestFirst.slice(4));
    expect(first.body.meta).toEqual({ page: 1, pageSize: 2, total: 5 });
    expect(past.body.data).toEqual([]);
    expect(past.body.meta.total).toBe(5);
  });

  it.each([['page=0'], ['page=x'], ['pageSize=0'], ['pageSize=101']])(
    'refuses %s with 400',
    async (query) => {
      const mine = await person();

      expect((await send('get', `/listings/mine?${query}`, mine.auth)).status).toBe(400);
    },
  );

  it('filters by one status, by several statuses, and by commodity', async () => {
    const milk = await makeMilk();
    const wheat = await makeWheat();
    const mine = await person();
    const draft = await saved(mine.organisation!.id, milk.commodity.id, day(1), 'DRAFT');
    const active = await saved(mine.organisation!.id, milk.commodity.id, day(2), 'ACTIVE');
    const cancelled = await saved(mine.organisation!.id, wheat.commodity.id, day(3), 'CANCELLED');

    const one = await send('get', '/listings/mine?status=ACTIVE', mine.auth);
    const two = await send('get', '/listings/mine?status=DRAFT,ACTIVE', mine.auth);
    const spaced = await send('get', '/listings/mine?status=DRAFT,%20CANCELLED', mine.auth);
    const byCommodity = await send(
      'get',
      `/listings/mine?commodityId=${wheat.commodity.id}`,
      mine.auth,
    );
    const both = await send(
      'get',
      `/listings/mine?status=CANCELLED&commodityId=${milk.commodity.id}`,
      mine.auth,
    );

    expect(ids(one)).toEqual([active.id]);
    expect(ids(two)).toEqual([active.id, draft.id]);
    expect(ids(spaced)).toEqual([cancelled.id, draft.id]);
    expect(ids(byCommodity)).toEqual([cancelled.id]);
    expect(both.body.data).toEqual([]);
    expect(one.body.meta.total).toBe(1);
  });

  it('refuses a wrong status and a wrong commodity id with 400 INVALID', async () => {
    const mine = await person();

    const status = await send('get', '/listings/mine?status=DRAFT,NOPE', mine.auth);
    const commodity = await send('get', '/listings/mine?commodityId=abc', mine.auth);

    expect(status.status).toBe(400);
    expect(details(status)).toEqual([{ field: 'status', code: 'INVALID' }]);
    expect(details(commodity)).toEqual([{ field: 'commodityId', code: 'INVALID' }]);
  });

  it('treats an empty status as "all"', async () => {
    const { commodity } = await makeMilk();
    const mine = await person();
    await saved(mine.organisation!.id, commodity.id, day(1));

    expect((await send('get', '/listings/mine?status=', mine.auth)).body.data).toHaveLength(1);
  });

  it('is not read as an id: /listings/mine is the list, not a bad id', async () => {
    const mine = await person();

    expect((await send('get', '/listings/mine', mine.auth)).status).toBe(200);
  });

  it('gives the full listing shape with places of different villages, and Hindi names', async () => {
    const { commodity } = await makeMilk();
    const mine = await person();
    const far = await makeVillage();
    await saved(mine.organisation!.id, commodity.id, day(1), 'DRAFT');
    await saved(mine.organisation!.id, commodity.id, day(2), 'DRAFT', far.id);

    const res = await send('get', '/listings/mine', mine.auth);

    expect(res.body.data[0].location.id).toBe(far.id);
    expect(res.body.data[1].location.id).toBe(mine.organisation!.locationId);
    for (const item of res.body.data) {
      expect(listingSchema.safeParse(item).success).toBe(true);
      expect(item.location.path.map((p: { type: string }) => p.type)).toEqual([
        'STATE',
        'DISTRICT',
        'BLOCK',
        'VILLAGE',
      ]);
      expect(item.unit).toEqual({ name: 'Litre', nameHi: 'लीटर', symbol: 'L' });
      expect(item.commodity.nameHi).toBe('दूध');
    }
  });
});

describe('GET /listings/:id', () => {
  async function posted() {
    const milk = await makeMilk();
    const seller = await person();
    const res = await send('post', '/listings', seller.auth, {
      commodityId: milk.commodity.id,
      quantity: 500,
      pricePerUnit: 49.99,
      attributes: [
        { key: 'fat_percent', value: 4.5 },
        { key: 'milk_type', value: 'cow' },
      ],
    });
    return { ...milk, seller, listing: res.body.data.listing };
  }

  it('gives the owner the listing: the same shape as when it was posted (numbers, choice label, unit)', async () => {
    const { seller, listing } = await posted();

    const res = await send('get', `/listings/${listing.id}`, seller.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toEqual(JSON.parse(JSON.stringify(listing)));
    expect(res.body.data.listing).toMatchObject({
      quantityTotal: 500,
      pricePerUnit: 49.99,
      unit: { symbol: 'L' },
    });
    expect(res.body.data.listing.attributes[0]).toMatchObject({ key: 'fat_percent', value: 4.5 });
  });

  it('gives a visitor 404 for a Draft (Step 1.7 made open listings public, a Draft stays private)', async () => {
    const { listing } = await posted();

    expect((await send('get', `/listings/${listing.id}`, null)).status).toBe(404);
  });

  it('gives 404 to another business, to a person with no business, and for a made-up id', async () => {
    const { listing, seller } = await posted();
    const stranger = await person();
    const nobody = await person(false);

    expect((await send('get', `/listings/${listing.id}`, stranger.auth)).status).toBe(404);
    expect((await send('get', `/listings/${listing.id}`, nobody.auth)).status).toBe(404);
    expect((await send('get', `/listings/${NO_ID}`, seller.auth)).status).toBe(404);
    expect((await send('get', '/listings/abc', seller.auth)).status).toBe(400);
  });

  it('still shows a Cancelled listing and a listing whose commodity was switched off', async () => {
    const { listing, seller, commodity } = await posted();
    await send('post', `/listings/${listing.id}/cancel`, seller.auth);
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });

    const res = await send('get', `/listings/${listing.id}`, seller.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.listing.status).toBe('CANCELLED');
  });

  it('shows a value whose choice was removed later, with no label', async () => {
    const { listing, seller, kind } = await posted();
    await prisma.commodityAttribute.update({
      where: { id: kind.id },
      data: {
        options: [
          { value: 'buffalo', label: 'Buffalo' },
          { value: 'mixed', label: 'Mixed' },
        ],
      },
    });

    const res = await send('get', `/listings/${listing.id}`, seller.auth);

    const value = res.body.data.listing.attributes.find(
      (a: { key: string }) => a.key === 'milk_type',
    );
    expect(value).toMatchObject({ value: 'cow', label: null, labelHi: null });
  });
});
