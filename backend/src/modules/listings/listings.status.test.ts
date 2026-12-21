import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { details, makeMilk, NO_ID, person, send } from '../../../tests/helpers/listings';

async function postedMilk(
  existing?: Awaited<ReturnType<typeof makeMilk>>,
  values: object[] = [{ key: 'fat_percent', value: 4.5 }],
) {
  const milk = existing ?? (await makeMilk());
  const seller = await person();
  const res = await send('post', '/listings', seller.auth, {
    commodityId: milk.commodity.id,
    quantity: 500,
    pricePerUnit: 50,
    attributes: values,
  });
  expect(res.status).toBe(201);
  return { ...milk, seller, id: res.body.data.listing.id as string };
}

const events = (id: string) =>
  prisma.listingEvent.findMany({
    where: { listingId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

describe('publish and cancel: who may', () => {
  it.each(['publish', 'cancel'])('%s: 401 without a login', async (action) => {
    const { id } = await postedMilk();

    expect((await send('post', `/listings/${id}/${action}`, null)).status).toBe(401);
  });

  it.each(['publish', 'cancel'])(
    '%s: 404 for another business, a person with no business and a made-up id; nothing changes',
    async (action) => {
      const { id } = await postedMilk();
      const stranger = await person();
      const nobody = await person(false);

      const results = [
        await send('post', `/listings/${id}/${action}`, stranger.auth),
        await send('post', `/listings/${id}/${action}`, nobody.auth),
        await send('post', `/listings/${NO_ID}/${action}`, stranger.auth),
      ];

      expect(results.map((r) => r.status)).toEqual([404, 404, 404]);
      expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT');
      expect(await events(id)).toHaveLength(1);
    },
  );

  it('400 for a bad id, and 403 BUSINESS_INACTIVE for a switched-off business', async () => {
    const { id, seller } = await postedMilk();
    expect((await send('post', '/listings/abc/publish', seller.auth)).status).toBe(400);
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });

    const res = await send('post', `/listings/${id}/publish`, seller.auth);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BUSINESS_INACTIVE');
  });
});

describe('publish', () => {
  it('turns a Draft into Active: sets publishedAt, writes one event, and answers with the listing', async () => {
    const { id, seller } = await postedMilk();

    const res = await send('post', `/listings/${id}/publish`, seller.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({ id, status: 'ACTIVE' });
    expect(res.body.data.listing.publishedAt).toEqual(expect.any(String));
    const saved = await prisma.listing.findUniqueOrThrow({ where: { id } });
    expect(saved.status).toBe('ACTIVE');
    expect(saved.publishedAt).toBeInstanceOf(Date);
    expect((await events(id)).map((e) => [e.fromStatus, e.toStatus, e.changedById])).toEqual([
      [null, 'DRAFT', seller.user.id],
      ['DRAFT', 'ACTIVE', seller.user.id],
    ]);
  });

  it('refuses every status except Draft with 409 INVALID_STATUS_CHANGE and the current status', async () => {
    const { id, seller } = await postedMilk();
    for (const status of [
      'ACTIVE',
      'CANCELLED',
      'PARTIALLY_FULFILLED',
      'SOLD',
      'EXPIRED',
    ] as const) {
      await prisma.listing.update({ where: { id }, data: { status } });

      const res = await send('post', `/listings/${id}/publish`, seller.auth);

      expect(res.status, status).toBe(409);
      expect(details(res)).toEqual([{ field: 'status', code: 'INVALID_STATUS_CHANGE', status }]);
      expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe(status);
    }
    expect(await events(id)).toHaveLength(1);
  });

  it('is blocked when the commodity was switched off (400 COMMODITY_INACTIVE), and the Draft stays', async () => {
    const { id, seller, commodity } = await postedMilk();
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });

    const res = await send('post', `/listings/${id}/publish`, seller.auth);

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'commodityId', code: 'COMMODITY_INACTIVE' }]);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT');
    expect(await events(id)).toHaveLength(1);
  });

  it('checks the values again with the rules of today and lists all problems', async () => {
    const { id, seller, fat, kind } = await postedMilk(undefined, [
      { key: 'fat_percent', value: 4.5 },
      { key: 'milk_type', value: 'cow' },
    ]);
    await prisma.commodityAttribute.update({ where: { id: fat.id }, data: { max: 4 } });
    await prisma.commodityAttribute.update({
      where: { id: kind.id },
      data: {
        options: [
          { value: 'buffalo', label: 'Buffalo' },
          { value: 'mixed', label: 'Mixed' },
        ],
      },
    });

    const res = await send('post', `/listings/${id}/publish`, seller.auth);

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_HIGH' },
      { field: 'attributes.milk_type', code: 'INVALID_CHOICE' },
    ]);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe('DRAFT');
  });

  it('does not ask for the value of an attribute that was switched off', async () => {
    const { id, seller, snf } = await postedMilk(undefined, [
      { key: 'fat_percent', value: 4 },
      { key: 'snf_percent', value: 99 - 90 },
    ]);
    await prisma.commodityAttribute.update({
      where: { id: snf.id },
      data: { isActive: false, max: 5 },
    });

    expect((await send('post', `/listings/${id}/publish`, seller.auth)).status).toBe(200);
  });
});

describe('cancel', () => {
  it.each(['DRAFT', 'ACTIVE'] as const)(
    'turns %s into Cancelled and writes one event',
    async (from) => {
      const { id, seller } = await postedMilk();
      if (from === 'ACTIVE') await send('post', `/listings/${id}/publish`, seller.auth);

      const res = await send('post', `/listings/${id}/cancel`, seller.auth);

      expect(res.status).toBe(200);
      expect(res.body.data.listing.status).toBe('CANCELLED');
      const list = await events(id);
      expect(list.at(-1)).toMatchObject({
        fromStatus: from,
        toStatus: 'CANCELLED',
        changedById: seller.user.id,
      });
    },
  );

  it('is final: cancel again, publish and edit are all refused', async () => {
    const { id, seller } = await postedMilk();
    await send('post', `/listings/${id}/cancel`, seller.auth);

    const again = await send('post', `/listings/${id}/cancel`, seller.auth);
    const publish = await send('post', `/listings/${id}/publish`, seller.auth);
    const edit = await send('put', `/listings/${id}`, seller.auth, { quantity: 5 });

    expect([again.status, publish.status, edit.status]).toEqual([409, 409, 409]);
    expect(details(again)).toEqual([
      { field: 'status', code: 'INVALID_STATUS_CHANGE', status: 'CANCELLED' },
    ]);
    expect(await events(id)).toHaveLength(2);
  });

  it.each(['PARTIALLY_FULFILLED', 'SOLD', 'EXPIRED'] as const)(
    'refuses to cancel a %s listing',
    async (status) => {
      const { id, seller } = await postedMilk();
      await prisma.listing.update({ where: { id }, data: { status } });

      expect((await send('post', `/listings/${id}/cancel`, seller.auth)).status).toBe(409);
    },
  );

  it('still works when the commodity or an attribute was switched off', async () => {
    const { id, seller, commodity } = await postedMilk();
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });

    expect((await send('post', `/listings/${id}/cancel`, seller.auth)).status).toBe(200);
  });
});

describe('GET /listings/:id/history', () => {
  it('lists the events oldest first with the person who did each', async () => {
    const { id, seller } = await postedMilk();
    await send('post', `/listings/${id}/publish`, seller.auth);
    await send('post', `/listings/${id}/cancel`, seller.auth);

    const res = await send('get', `/listings/${id}/history`, seller.auth);

    expect(res.status).toBe(200);
    const list = res.body.data.events;
    expect(
      list.map((e: { fromStatus: string | null; toStatus: string }) => [e.fromStatus, e.toStatus]),
    ).toEqual([
      [null, 'DRAFT'],
      ['DRAFT', 'ACTIVE'],
      ['ACTIVE', 'CANCELLED'],
    ]);
    expect(list[0]).toEqual({
      id: expect.any(String),
      fromStatus: null,
      toStatus: 'DRAFT',
      changedBy: { id: seller.user.id, name: seller.user.name },
      createdAt: expect.any(String),
    });
    expect(Object.keys(list[0]).sort()).toEqual([
      'changedBy',
      'createdAt',
      'fromStatus',
      'id',
      'toStatus',
    ]);
  });

  it('gives 401 without a login, and 404 to another business, to a person with no business and for a made-up id', async () => {
    const { id, seller } = await postedMilk();
    const stranger = await person();
    const nobody = await person(false);

    expect((await send('get', `/listings/${id}/history`, null)).status).toBe(401);
    expect((await send('get', `/listings/${id}/history`, stranger.auth)).status).toBe(404);
    expect((await send('get', `/listings/${id}/history`, nobody.auth)).status).toBe(404);
    expect((await send('get', `/listings/${NO_ID}/history`, seller.auth)).status).toBe(404);
    expect((await send('get', '/listings/abc/history', seller.auth)).status).toBe(400);
  });
});

describe('status changes at the same time', () => {
  it('publish pressed 6 times at once: one 200, five 409, one ACTIVE event', async () => {
    const milk = await makeMilk();
    for (let round = 0; round < 5; round += 1) {
      const { id, seller } = await postedMilk(milk);

      const results = await Promise.all(
        Array.from({ length: 6 }, () => send('post', `/listings/${id}/publish`, seller.auth)),
      );

      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(5);
      const list = await events(id);
      expect(list.map((e) => e.toStatus)).toEqual(['DRAFT', 'ACTIVE']);
    }
  });

  it('publish and cancel at once end in one clean state with events that match', async () => {
    const milk = await makeMilk();
    for (let round = 0; round < 8; round += 1) {
      const { id, seller } = await postedMilk(milk);

      const results = await Promise.all([
        send('post', `/listings/${id}/publish`, seller.auth),
        send('post', `/listings/${id}/cancel`, seller.auth),
        send('post', `/listings/${id}/publish`, seller.auth),
        send('post', `/listings/${id}/cancel`, seller.auth),
      ]);

      expect(results.every((r) => [200, 409].includes(r.status))).toBe(true);
      const saved = await prisma.listing.findUniqueOrThrow({ where: { id } });
      const list = await events(id);
      expect(saved.status).toBe('CANCELLED');
      // The events form an unbroken chain from nothing to the final status.
      expect(list[0].fromStatus).toBeNull();
      for (let i = 1; i < list.length; i += 1)
        expect(list[i].fromStatus).toBe(list[i - 1].toStatus);
      expect(list.at(-1)!.toStatus).toBe(saved.status);
      expect(list.length - 1).toBe(results.filter((r) => r.status === 200).length);
    }
  });
});
