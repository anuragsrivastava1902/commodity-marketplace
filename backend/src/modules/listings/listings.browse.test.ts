import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  createTestListing,
  createTestLocation,
  createTestOrganisation,
} from '../../../tests/helpers/factories';
import {
  authFor,
  details,
  makeMilk,
  makeVillage,
  makeWheat,
  person,
  send,
} from '../../../tests/helpers/listings';

const day = (n: number) => new Date(Date.UTC(2026, 0, n));
type Status = 'DRAFT' | 'ACTIVE' | 'CANCELLED' | 'SOLD' | 'EXPIRED' | 'PARTIALLY_FULFILLED';

// An Active listing, published on a chosen day. Pass `extra` to change anything.
function open(
  organisationId: string,
  commodityId: string,
  publishedAt = day(1),
  extra: { status?: Status; locationId?: string } = {},
) {
  return createTestListing({
    organisationId,
    commodityId,
    status: 'ACTIVE',
    publishedAt,
    ...extra,
  });
}

const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((l) => l.id);

describe('GET /listings (the public marketplace)', () => {
  it('needs no login and shows only Active listings', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const active = await open(seller.organisation!.id, commodity.id);
    for (const status of ['DRAFT', 'CANCELLED', 'SOLD', 'EXPIRED'] as const) {
      await createTestListing({
        organisationId: seller.organisation!.id,
        commodityId: commodity.id,
        status,
      });
    }

    const res = await send('get', '/listings', null);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([active.id]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 1 });
  });

  it('also shows a Partly sold listing (it still has stock)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await open(seller.organisation!.id, commodity.id, day(1), {
      status: 'PARTIALLY_FULFILLED',
    });

    expect(ids(await send('get', '/listings', null))).toEqual([listing.id]);
  });

  it('hides the listings of a switched-off business, and shows them again when it is on', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await open(seller.organisation!.id, commodity.id);

    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });
    const off = await send('get', '/listings', null);
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: true },
    });
    const on = await send('get', '/listings', null);

    expect(off.body.data).toEqual([]);
    expect(off.body.meta.total).toBe(0);
    expect(ids(on)).toEqual([listing.id]);
  });

  it('hides the listings of a switched-off commodity', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    await open(seller.organisation!.id, commodity.id);
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });

    const res = await send('get', '/listings', null);

    expect(res.body.data).toEqual([]);
  });

  it('shows the listings of several businesses and commodities together', async () => {
    const milk = await makeMilk();
    const wheat = await makeWheat();
    const a = await person();
    const b = await person();
    const one = await open(a.organisation!.id, milk.commodity.id, day(1));
    const two = await open(b.organisation!.id, wheat.commodity.id, day(2));

    const res = await send('get', '/listings', null);

    expect(ids(res)).toEqual([two.id, one.id]);
    expect(res.body.data.map((l: { commodity: { code: string } }) => l.commodity.code)).toEqual([
      'WHEAT',
      'MILK',
    ]);
  });

  it('shows the newest PUBLISHED first, and keeps a fixed order for equal times', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const old = await open(seller.organisation!.id, commodity.id, day(1));
    const newest = await open(seller.organisation!.id, commodity.id, day(9));
    const tieA = await open(seller.organisation!.id, commodity.id, day(5));
    const tieB = await open(seller.organisation!.id, commodity.id, day(5));
    const [tieFirst, tieSecond] = [tieA.id, tieB.id].sort().reverse();

    const first = ids(await send('get', '/listings', null));
    const second = ids(await send('get', '/listings', null));

    expect(first).toEqual([newest.id, tieFirst, tieSecond, old.id]);
    expect(second).toEqual(first);
  });

  it('gives pages with the right total, an empty page past the end, and checks the limits', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    for (let i = 1; i <= 5; i++) await open(seller.organisation!.id, commodity.id, day(i));

    const first = await send('get', '/listings?pageSize=2', null);
    const last = await send('get', '/listings?pageSize=2&page=3', null);
    const past = await send('get', '/listings?pageSize=2&page=4', null);

    expect(first.body.data).toHaveLength(2);
    expect(first.body.meta).toEqual({ page: 1, pageSize: 2, total: 5 });
    expect(last.body.data).toHaveLength(1);
    expect(past.body.data).toEqual([]);
    expect(past.body.meta.total).toBe(5);
    for (const bad of ['pageSize=51', 'pageSize=0', 'page=0', 'page=abc']) {
      const res = await send('get', `/listings?${bad}`, null);
      expect(res.status, bad).toBe(400);
    }
    expect((await send('get', '/listings?pageSize=50', null)).status).toBe(200);
  });

  it('filters by commodity', async () => {
    const milk = await makeMilk();
    const wheat = await makeWheat();
    const seller = await person();
    const m = await open(seller.organisation!.id, milk.commodity.id);
    const w = await open(seller.organisation!.id, wheat.commodity.id);

    expect(ids(await send('get', `/listings?commodityId=${milk.commodity.id}`, null))).toEqual([
      m.id,
    ]);
    expect(ids(await send('get', `/listings?commodityId=${wheat.commodity.id}`, null))).toEqual([
      w.id,
    ]);
  });

  it('filters by place: a state, a district, a block and a village', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const state = await createTestLocation({ type: 'STATE' });
    const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
    const blockA = await createTestLocation({ type: 'BLOCK', parentId: district.id });
    const blockB = await createTestLocation({ type: 'BLOCK', parentId: district.id });
    const v1 = await createTestLocation({ type: 'VILLAGE', parentId: blockA.id });
    const v2 = await createTestLocation({ type: 'VILLAGE', parentId: blockA.id });
    const v3 = await createTestLocation({ type: 'VILLAGE', parentId: blockB.id });
    const elsewhere = await makeVillage();
    const l1 = await open(seller.organisation!.id, commodity.id, day(1), { locationId: v1.id });
    const l2 = await open(seller.organisation!.id, commodity.id, day(2), { locationId: v2.id });
    const l3 = await open(seller.organisation!.id, commodity.id, day(3), { locationId: v3.id });
    const far = await open(seller.organisation!.id, commodity.id, day(4), {
      locationId: elsewhere.id,
    });

    const inside = async (id: string) => ids(await send('get', `/listings?locationId=${id}`, null));

    expect(await inside(state.id)).toEqual([l3.id, l2.id, l1.id]);
    expect(await inside(district.id)).toEqual([l3.id, l2.id, l1.id]);
    expect(await inside(blockA.id)).toEqual([l2.id, l1.id]);
    expect(await inside(blockB.id)).toEqual([l3.id]);
    expect(await inside(v1.id)).toEqual([l1.id]);
    expect(await inside(elsewhere.id)).toEqual([far.id]);
  });

  it('gives the right total with the place filter and pages', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const village = await makeVillage();
    for (let i = 1; i <= 3; i++) {
      await open(seller.organisation!.id, commodity.id, day(i), { locationId: village.id });
    }
    await open(seller.organisation!.id, commodity.id, day(5));

    const res = await send('get', `/listings?locationId=${village.id}&pageSize=2`, null);

    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 2, total: 3 });
  });

  it('uses both filters together', async () => {
    const milk = await makeMilk();
    const wheat = await makeWheat();
    const seller = await person();
    const here = await makeVillage();
    const there = await makeVillage();
    const target = await open(seller.organisation!.id, milk.commodity.id, day(1), {
      locationId: here.id,
    });
    await open(seller.organisation!.id, wheat.commodity.id, day(2), { locationId: here.id });
    await open(seller.organisation!.id, milk.commodity.id, day(3), { locationId: there.id });

    const res = await send(
      'get',
      `/listings?commodityId=${milk.commodity.id}&locationId=${here.id}`,
      null,
    );

    expect(ids(res)).toEqual([target.id]);
  });

  it('does not count a hidden listing in a place filter', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const village = await makeVillage();
    await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      locationId: village.id,
      status: 'CANCELLED',
    });

    const res = await send('get', `/listings?locationId=${village.id}`, null);

    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('gives an empty list (not an error) for a place or commodity that does not exist or has nothing', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    await open(seller.organisation!.id, commodity.id);
    const empty = await makeVillage();
    const NOBODY = '00000000-0000-7000-8000-000000000000';

    for (const query of [
      `locationId=${NOBODY}`,
      `commodityId=${NOBODY}`,
      `locationId=${empty.id}`,
    ]) {
      const res = await send('get', `/listings?${query}`, null);
      expect(res.status, query).toBe(200);
      expect(res.body.data, query).toEqual([]);
      expect(res.body.meta.total, query).toBe(0);
    }
  });

  it('gives 400 for a filter that is not a UUID', async () => {
    for (const query of ['commodityId=milk', 'locationId=12', 'locationId=']) {
      const res = await send('get', `/listings?${query}`, null);
      expect(res.status, query).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  describe('who sees the seller phone', () => {
    it('hides it from a visitor, and shows it to a logged-in person (also one with no business)', async () => {
      const { commodity } = await makeMilk();
      const seller = await person(true, { phone: '9123456780' });
      await open(seller.organisation!.id, commodity.id);
      const buyer = await person(false);

      const visitor = await send('get', '/listings', null);
      const loggedIn = await send('get', '/listings', buyer.auth);

      expect(visitor.body.data[0].seller.phone).toBeNull();
      expect(JSON.stringify(visitor.body)).not.toContain('9123456780');
      expect(loggedIn.body.data[0].seller.phone).toBe('9123456780');
    });

    it('gives 401 for a wrong token (the website then logs the person out)', async () => {
      const res = await send('get', '/listings', 'Bearer abc.def.ghi');

      expect(res.status).toBe(401);
    });

    it('gives 401 for the token of a disabled user', async () => {
      const buyer = await person(false);
      await prisma.user.update({ where: { id: buyer.user.id }, data: { isActive: false } });

      expect((await send('get', '/listings', buyer.auth)).status).toBe(401);
    });
  });

  describe('what is in the answer', () => {
    it('has the seller block and isMine, and nothing private', async () => {
      const { commodity } = await makeMilk();
      const seller = await person(true, { name: 'Shree Ram Dairy', businessType: 'DAIRY' });
      const listing = await open(seller.organisation!.id, commodity.id);

      const res = await send('get', '/listings', null);
      const item = res.body.data[0];

      expect(item.id).toBe(listing.id);
      expect(Object.keys(item.seller).sort()).toEqual([
        'businessType',
        'id',
        'location',
        'name',
        'phone',
      ]);
      // The id of the business is public since Step 2.2 (it opens the seller page).
      expect(item.seller.id).toBe(seller.organisation!.id);
      expect(item.seller).toMatchObject({ name: 'Shree Ram Dairy', businessType: 'DAIRY' });
      expect(item.seller.location.path.map((p: { type: string }) => p.type)).toEqual([
        'STATE',
        'DISTRICT',
        'BLOCK',
        'VILLAGE',
      ]);
      expect(item.isMine).toBe(false);
      // The id of a PERSON is never sent, and there is no history.
      const text = JSON.stringify(item);
      expect(text).not.toContain(seller.user.id);
      expect(item).not.toHaveProperty('organisationId');
      expect(item).not.toHaveProperty('events');
    });

    it('has isMine true for the owner business and false for others', async () => {
      const { commodity } = await makeMilk();
      const seller = await person();
      const other = await person();
      await open(seller.organisation!.id, commodity.id);

      expect((await send('get', '/listings', seller.auth)).body.data[0].isMine).toBe(true);
      expect((await send('get', '/listings', other.auth)).body.data[0].isMine).toBe(false);
      expect((await send('get', '/listings', null)).body.data[0].isMine).toBe(false);
    });

    it('does not show the owner a Draft of their own here (this is the public list)', async () => {
      const { commodity } = await makeMilk();
      const seller = await person();
      await createTestListing({
        organisationId: seller.organisation!.id,
        commodityId: commodity.id,
        status: 'DRAFT',
      });

      const res = await send('get', '/listings', seller.auth);

      expect(res.body.data).toEqual([]);
    });

    it('shows the quality values with their labels, in the order of the form', async () => {
      const { commodity, fat, kind } = await makeMilk();
      const seller = await person();
      const listing = await open(seller.organisation!.id, commodity.id);
      await prisma.listingAttribute.createMany({
        data: [
          { listingId: listing.id, attributeId: kind.id, choiceValue: 'cow' },
          { listingId: listing.id, attributeId: fat.id, numberValue: 4.5 },
        ],
      });

      const res = await send('get', '/listings', null);

      expect(res.body.data[0].attributes.map((a: { key: string }) => a.key)).toEqual([
        'fat_percent',
        'milk_type',
      ]);
      expect(res.body.data[0].attributes[1]).toMatchObject({
        value: 'cow',
        label: 'Cow',
        labelHi: 'गाय',
      });
    });
  });

  it('reads the place paths with a fixed number of queries, not one per listing', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    for (let i = 1; i <= 12; i++) await open(seller.organisation!.id, commodity.id, day(i));
    const logged: string[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const original = (prisma as any).$queryRaw;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (prisma as any).$queryRaw = (...args: unknown[]) => {
      logged.push('raw');
      return original.apply(prisma, args);
    };
    try {
      const res = await send('get', '/listings?pageSize=12', null);
      expect(res.body.data).toHaveLength(12);
    } finally {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (prisma as any).$queryRaw = original;
    }

    expect(logged).toHaveLength(1);
  });

  it('shows the Hindi names that are saved (the client picks the language)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    await open(seller.organisation!.id, commodity.id);

    const item = (await send('get', '/listings', null)).body.data[0];

    expect(item.commodity).toMatchObject({ name: 'Milk', nameHi: 'दूध' });
    expect(item.unit).toMatchObject({ name: 'Litre', nameHi: 'लीटर', symbol: 'L' });
  });
});

describe('the other routes did not become public by accident', () => {
  it('still need a login: create, change, publish, cancel, history, mine', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await open(seller.organisation!.id, commodity.id);
    const calls: Array<['get' | 'post' | 'put', string]> = [
      ['post', '/listings'],
      ['put', `/listings/${listing.id}`],
      ['post', `/listings/${listing.id}/publish`],
      ['post', `/listings/${listing.id}/cancel`],
      ['get', `/listings/${listing.id}/history`],
      ['get', '/listings/mine'],
    ];

    for (const [method, url] of calls) {
      const res = await send(method, url, null, method === 'get' ? undefined : {});
      expect(res.status, `${method} ${url}`).toBe(401);
    }
  });

  it('makes the 400 for a bad query look like the other lists', async () => {
    const res = await send('get', '/listings?pageSize=500', null);

    expect(res.status).toBe(400);
    expect(details(res)[0]).toMatchObject({ field: 'pageSize' });
    expect(authFor('x')).toContain('Bearer');
    expect(createTestOrganisation).toBeTypeOf('function');
  });
});
