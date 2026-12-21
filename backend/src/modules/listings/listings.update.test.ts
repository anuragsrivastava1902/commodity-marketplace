import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  details,
  makeMilk,
  makeVillage,
  NO_ID,
  person,
  send,
} from '../../../tests/helpers/listings';

// A saved milk listing of a business (made through the endpoint, like a real seller).
async function postedMilk(extra: object = {}, existing?: Awaited<ReturnType<typeof makeMilk>>) {
  const milk = existing ?? (await makeMilk());
  const seller = await person();
  const res = await send('post', '/listings', seller.auth, {
    commodityId: milk.commodity.id,
    quantity: 500,
    pricePerUnit: 50,
    description: 'Fresh milk',
    attributes: [
      { key: 'fat_percent', value: 4.5 },
      { key: 'milk_type', value: 'cow' },
    ],
    ...extra,
  });
  expect(res.status).toBe(201);
  return { ...milk, seller, id: res.body.data.listing.id as string };
}

const reload = (id: string) =>
  prisma.listing.findUniqueOrThrow({ where: { id }, include: { attributes: true } });

describe('PUT /listings/:id: who may change', () => {
  it('gives 401 without a login', async () => {
    const { id } = await postedMilk();

    expect((await send('put', `/listings/${id}`, null, { quantity: 5 })).status).toBe(401);
  });

  it('gives 404 to another business and to a person with no business, and changes nothing', async () => {
    const { id } = await postedMilk();
    const stranger = await person();
    const nobody = await person(false);

    const a = await send('put', `/listings/${id}`, stranger.auth, { quantity: 5 });
    const b = await send('put', `/listings/${id}`, nobody.auth, { quantity: 5 });

    expect([a.status, b.status]).toEqual([404, 404]);
    expect((await reload(id)).quantityTotal.toString()).toBe('500');
  });

  it('gives 404 for a made-up id and 400 for a bad id', async () => {
    const seller = await person();

    expect((await send('put', `/listings/${NO_ID}`, seller.auth, { quantity: 5 })).status).toBe(
      404,
    );
    expect((await send('put', '/listings/abc', seller.auth, { quantity: 5 })).status).toBe(400);
  });

  it('gives 403 BUSINESS_INACTIVE when the business is switched off', async () => {
    const { id, seller } = await postedMilk();
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });

    const res = await send('put', `/listings/${id}`, seller.auth, { quantity: 5 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('BUSINESS_INACTIVE');
  });
});

describe('PUT /listings/:id: changing fields', () => {
  it('changes quantity, price and description; the available quantity moves with the total', async () => {
    const { id, seller } = await postedMilk();

    const res = await send('put', `/listings/${id}`, seller.auth, {
      quantity: 800,
      pricePerUnit: 55.5,
      description: 'Better',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({
      quantityTotal: 800,
      quantityAvailable: 800,
      pricePerUnit: 55.5,
      description: 'Better',
      status: 'DRAFT',
    });
    const saved = await reload(id);
    expect(saved.quantityAvailable.toString()).toBe('800');
    expect(saved.attributes).toHaveLength(2);
  });

  it('removes the description with null or an empty text', async () => {
    const { id, seller } = await postedMilk();

    expect(
      (await send('put', `/listings/${id}`, seller.auth, { description: null })).body.data.listing
        .description,
    ).toBeNull();
    await send('put', `/listings/${id}`, seller.auth, { description: 'Again' });
    expect(
      (await send('put', `/listings/${id}`, seller.auth, { description: '  ' })).body.data.listing
        .description,
    ).toBeNull();
  });

  it('gives 400 NO_CHANGES for an empty body, and ignores commodityId and status', async () => {
    const { id, seller, commodity } = await postedMilk();

    const empty = await send('put', `/listings/${id}`, seller.auth, {});
    const ignored = await send('put', `/listings/${id}`, seller.auth, {
      quantity: 600,
      commodityId: NO_ID,
      status: 'ACTIVE',
    });

    expect(empty.status).toBe(400);
    expect(details(empty)).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
    expect(ignored.status).toBe(200);
    const saved = await reload(id);
    expect(saved.commodityId).toBe(commodity.id);
    expect(saved.status).toBe('DRAFT');
  });

  it('checks every field like POST does', async () => {
    const { id, seller } = await postedMilk();

    const res = await send('put', `/listings/${id}`, seller.auth, {
      quantity: 0,
      pricePerUnit: 1.234,
      description: 'x'.repeat(501),
    });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual(
      expect.arrayContaining([
        { field: 'quantity', code: 'TOO_LOW' },
        { field: 'pricePerUnit', code: 'TOO_MANY_DECIMALS' },
        { field: 'description', code: 'TOO_LONG' },
      ]),
    );
  });
});

describe('PUT /listings/:id: the quantity that is already sold', () => {
  it('refuses a quantity below what is sold (QUANTITY_BELOW_SOLD) and accepts exactly the sold quantity', async () => {
    const { id, seller } = await postedMilk();
    // 200 are sold (Phase 3 will do this; here it is written directly).
    await prisma.listing.update({ where: { id }, data: { quantityAvailable: 300 } });

    const below = await send('put', `/listings/${id}`, seller.auth, { quantity: 199 });
    const equal = await send('put', `/listings/${id}`, seller.auth, { quantity: 200 });
    const more = await send('put', `/listings/${id}`, seller.auth, { quantity: 1000 });

    expect(below.status).toBe(400);
    expect(details(below)).toEqual([{ field: 'quantity', code: 'QUANTITY_BELOW_SOLD' }]);
    expect(equal.body.data.listing).toMatchObject({ quantityTotal: 200, quantityAvailable: 0 });
    expect(more.body.data.listing).toMatchObject({ quantityTotal: 1000, quantityAvailable: 800 });
  });
});

describe('PUT /listings/:id: the village', () => {
  it('can move to another active village, and refuses a bad one', async () => {
    const { id, seller } = await postedMilk();
    const other = await makeVillage();
    const off = await makeVillage({ isActive: false });

    const ok = await send('put', `/listings/${id}`, seller.auth, { locationId: other.id });
    const inactive = await send('put', `/listings/${id}`, seller.auth, { locationId: off.id });
    const unknown = await send('put', `/listings/${id}`, seller.auth, { locationId: NO_ID });

    expect(ok.body.data.listing.location.id).toBe(other.id);
    expect(details(inactive)).toEqual([{ field: 'locationId', code: 'LOCATION_INACTIVE' }]);
    expect(unknown.status).toBe(404);
  });

  it('keeps the same village even when it was switched off since', async () => {
    const { id, seller } = await postedMilk();
    const listing = await reload(id);
    await prisma.location.update({ where: { id: listing.locationId }, data: { isActive: false } });

    const res = await send('put', `/listings/${id}`, seller.auth, {
      locationId: listing.locationId,
      quantity: 400,
    });

    expect(res.status).toBe(200);
  });
});

describe('PUT /listings/:id: the values', () => {
  it('replaces the whole list of values, and can clear an optional one', async () => {
    const { id, seller } = await postedMilk();

    const res = await send('put', `/listings/${id}`, seller.auth, {
      attributes: [
        { key: 'fat_percent', value: 6 },
        { key: 'snf_percent', value: 8.5 },
      ],
    });

    expect(res.status).toBe(200);
    expect(
      res.body.data.listing.attributes.map((a: { key: string; value: unknown }) => [
        a.key,
        a.value,
      ]),
    ).toEqual([
      ['fat_percent', 6],
      ['snf_percent', 8.5],
    ]);
    expect(await prisma.listingAttribute.count({ where: { listingId: id } })).toBe(2);
  });

  it('shows value problems together under attributes.<key> and changes nothing', async () => {
    const { id, seller } = await postedMilk();

    const res = await send('put', `/listings/${id}`, seller.auth, {
      quantity: 999,
      attributes: [
        { key: 'fat_percent', value: 50 },
        { key: 'milk_type', value: 'goat' },
      ],
    });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([
      { field: 'attributes.fat_percent', code: 'TOO_HIGH' },
      { field: 'attributes.milk_type', code: 'INVALID_CHOICE' },
    ]);
    const saved = await reload(id);
    expect(saved.quantityTotal.toString()).toBe('500');
    expect(saved.attributes).toHaveLength(2);
  });

  it('keeps the value of an attribute that was switched off, and does not ask for it again', async () => {
    const { id, seller, snf } = await postedMilk({
      attributes: [
        { key: 'fat_percent', value: 4 },
        { key: 'snf_percent', value: 8 },
      ],
    });
    await prisma.commodityAttribute.update({ where: { id: snf.id }, data: { isActive: false } });

    const res = await send('put', `/listings/${id}`, seller.auth, {
      attributes: [{ key: 'fat_percent', value: 5 }],
    });

    expect(res.status).toBe(200);
    const saved = await reload(id);
    expect(saved.attributes).toHaveLength(2);
    expect(saved.attributes.find((a) => a.attributeId === snf.id)?.numberValue?.toString()).toBe(
      '8',
    );
    expect(res.body.data.listing.attributes.map((a: { key: string }) => a.key)).toEqual([
      'fat_percent',
      'snf_percent',
    ]);
  });

  it("checks ALL saved values again with today's rules when the listing is edited (decision 10)", async () => {
    const { id, seller, fat } = await postedMilk();
    // The admin makes the range stricter: the saved 4.5 no longer fits.
    await prisma.commodityAttribute.update({ where: { id: fat.id }, data: { max: 4 } });

    const price = await send('put', `/listings/${id}`, seller.auth, { pricePerUnit: 60 });
    const fix = await send('put', `/listings/${id}`, seller.auth, {
      pricePerUnit: 60,
      attributes: [{ key: 'fat_percent', value: 3.9 }],
    });

    expect(price.status).toBe(400);
    expect(details(price)).toEqual([{ field: 'attributes.fat_percent', code: 'TOO_HIGH' }]);
    expect(fix.status).toBe(200);
    expect(fix.body.data.listing.pricePerUnit).toBe(60);
  });

  it('asks for an attribute that became required after the listing was saved', async () => {
    const { id, seller, kind } = await postedMilk({
      attributes: [{ key: 'fat_percent', value: 4 }],
    });
    await prisma.commodityAttribute.update({ where: { id: kind.id }, data: { isRequired: true } });

    const res = await send('put', `/listings/${id}`, seller.auth, { quantity: 100 });

    expect(details(res)).toEqual([{ field: 'attributes.milk_type', code: 'REQUIRED' }]);
  });
});

describe('PUT /listings/:id: status', () => {
  it('can change an Active listing, but not a Cancelled one (409 LISTING_NOT_EDITABLE)', async () => {
    const { id, seller } = await postedMilk();
    await prisma.listing.update({ where: { id }, data: { status: 'ACTIVE' } });
    const active = await send('put', `/listings/${id}`, seller.auth, { quantity: 700 });
    await prisma.listing.update({ where: { id }, data: { status: 'CANCELLED' } });

    const cancelled = await send('put', `/listings/${id}`, seller.auth, { quantity: 900 });

    expect(active.status).toBe(200);
    expect(cancelled.status).toBe(409);
    expect(details(cancelled)).toEqual([{ field: 'status', code: 'LISTING_NOT_EDITABLE' }]);
    expect((await reload(id)).quantityTotal.toString()).toBe('700');
  });

  it('refuses every status that is not Draft or Active', async () => {
    const { id, seller } = await postedMilk();
    for (const status of ['PARTIALLY_FULFILLED', 'SOLD', 'EXPIRED'] as const) {
      await prisma.listing.update({ where: { id }, data: { status } });
      expect(
        (await send('put', `/listings/${id}`, seller.auth, { quantity: 5 })).status,
        status,
      ).toBe(409);
    }
  });
});

describe('PUT /listings/:id: edits at the same time', () => {
  it('several edits at once all succeed and leave ONE consistent state (quantity and value from the same edit)', async () => {
    const milk = await makeMilk();
    for (let round = 0; round < 5; round += 1) {
      const { id, seller } = await postedMilk({}, milk);

      const results = await Promise.all(
        Array.from({ length: 6 }, (_, i) =>
          send('put', `/listings/${id}`, seller.auth, {
            quantity: 100 + i,
            attributes: [
              { key: 'fat_percent', value: i + 1 },
              { key: 'snf_percent', value: i + 1 },
            ],
          }),
        ),
      );

      expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200, 200]);
      const saved = await reload(id);
      const winner = Number(saved.quantityTotal) - 100;
      expect(saved.attributes).toHaveLength(2);
      for (const value of saved.attributes) expect(Number(value.numberValue)).toBe(winner + 1);
      expect(saved.quantityAvailable.toString()).toBe(saved.quantityTotal.toString());
    }
  });
});
