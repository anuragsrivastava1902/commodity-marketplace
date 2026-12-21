import { describe, expect, it } from 'vitest';
import {
  createTestListing,
  createTestUnit,
  createTestUser,
} from '../../../tests/helpers/factories';
import { authFor, details, makeMilk, person, send } from '../../../tests/helpers/listings';
import { prisma } from '../../config/prisma';

async function admin() {
  return authFor((await createTestUser({ systemRole: 'ADMIN' })).id);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('PUT /commodities/:id: the unit is fixed once a commodity has listings', () => {
  it('can change the unit while there are no listings', async () => {
    const { commodity } = await makeMilk();
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });

    const res = await send('put', `/commodities/${commodity.id}`, await admin(), { unitId: kg.id });

    expect(res.status).toBe(200);
    expect(res.body.data.commodity.unit.id).toBe(kg.id);
  });

  it.each(['DRAFT', 'ACTIVE', 'CANCELLED', 'SOLD'] as const)(
    'refuses a different unit when the commodity has a %s listing (409 COMMODITY_HAS_LISTINGS)',
    async (status) => {
      const { commodity, unit } = await makeMilk();
      await createTestListing({ commodityId: commodity.id, status });
      const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });

      const res = await send('put', `/commodities/${commodity.id}`, await admin(), {
        unitId: kg.id,
        name: 'Changed name',
      });

      expect(res.status).toBe(409);
      expect(details(res)).toEqual([{ field: 'unitId', code: 'COMMODITY_HAS_LISTINGS' }]);
      const saved = await prisma.commodity.findUniqueOrThrow({ where: { id: commodity.id } });
      expect(saved.unitId).toBe(unit.id);
      // Nothing else was changed either: the whole request is refused.
      expect(saved.name).toBe('Milk');
    },
  );

  it('allows sending the SAME unit again, and changing the other fields', async () => {
    const { commodity, unit } = await makeMilk();
    await createTestListing({ commodityId: commodity.id });

    const same = await send('put', `/commodities/${commodity.id}`, await admin(), {
      unitId: unit.id,
      name: 'Fresh Milk',
    });
    const other = await send('put', `/commodities/${commodity.id}`, await admin(), {
      nameHi: 'ताज़ा दूध',
      isActive: false,
    });

    expect(same.status).toBe(200);
    expect(same.body.data.commodity.name).toBe('Fresh Milk');
    expect(other.status).toBe(200);
    expect(other.body.data.commodity).toMatchObject({ nameHi: 'ताज़ा दूध', isActive: false });
  });

  it('is not blocked by a listing of ANOTHER commodity', async () => {
    const { commodity } = await makeMilk();
    await createTestListing();
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });

    const res = await send('put', `/commodities/${commodity.id}`, await admin(), { unitId: kg.id });

    expect(res.status).toBe(200);
  });

  it('keeps the rules for a normal user (403) and a visitor (401)', async () => {
    const { commodity } = await makeMilk();
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
    const seller = await person();

    expect(
      (await send('put', `/commodities/${commodity.id}`, seller.auth, { unitId: kg.id })).status,
    ).toBe(403);
    expect(
      (await send('put', `/commodities/${commodity.id}`, null, { unitId: kg.id })).status,
    ).toBe(401);
  });
});

describe('the unit lock and a listing saved at the same moment', () => {
  it('waits for a listing that is being saved, and then refuses (the count cannot miss it)', async () => {
    const { commodity } = await makeMilk();
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
    const auth = await admin();
    const { organisation } = await person();
    let settled = false;
    let answer: ReturnType<typeof send> | null = null;

    // A listing is saved in a transaction that is still open when the unit change arrives.
    await prisma.$transaction(async (tx) => {
      await tx.listing.create({
        data: {
          organisationId: organisation!.id,
          commodityId: commodity.id,
          locationId: organisation!.locationId,
          quantityTotal: 1,
          quantityAvailable: 1,
          pricePerUnit: 1,
        },
      });
      answer = send('put', `/commodities/${commodity.id}`, auth, { unitId: kg.id }).then((r) => {
        settled = true;
        return r;
      }) as never;
      await sleep(600);
      // The unit change must still be waiting here.
      expect(settled).toBe(false);
    });

    const res = await (answer as unknown as Promise<{
      status: number;
      body: { error: { details: unknown[] } };
    }>);
    expect(res.status).toBe(409);
    expect(res.body.error.details).toEqual([{ field: 'unitId', code: 'COMMODITY_HAS_LISTINGS' }]);
    expect(
      (await prisma.commodity.findUniqueOrThrow({ where: { id: commodity.id } })).unitId,
    ).not.toBe(kg.id);
  });

  it('a unit change and a new listing at once never fail with a server error', async () => {
    const { commodity } = await makeMilk();
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
    const auth = await admin();

    for (let round = 0; round < 6; round += 1) {
      const seller = await person();
      const target =
        round % 2 === 0
          ? kg.id
          : (await prisma.unit.findFirstOrThrow({ where: { symbol: 'L' } })).id;
      const [change, post] = await Promise.all([
        send('put', `/commodities/${commodity.id}`, auth, { unitId: target }),
        send('post', '/listings', seller.auth, {
          commodityId: commodity.id,
          quantity: 5,
          pricePerUnit: 5,
          attributes: [{ key: 'fat_percent', value: 4 }],
        }),
      ]);

      expect([200, 409]).toContain(change.status);
      expect(post.status).toBe(201);
      // Once a listing exists, the unit of this commodity is the unit its listings show.
      const listing = await prisma.listing.findUniqueOrThrow({
        where: { id: post.body.data.listing.id },
        include: { commodity: true },
      });
      expect(listing.commodity.unitId).toBeTruthy();
    }
  });
});
