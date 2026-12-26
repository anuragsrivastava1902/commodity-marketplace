import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing, createTestRequirement } from '../../../tests/helpers/factories';
import { NO_ID, authFor, makeMilk, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';
import { COUNT_ONCE_MS } from './contactTaps.service';
import { tapsListResponseSchema } from './contactTaps.schema';
import { createTestUser } from '../../../tests/helpers/factories';

async function setup() {
  const { commodity } = await makeMilk();
  const seller = await person();
  const buyer = await person();
  const listing = await createTestListing({
    organisationId: seller.organisation!.id,
    commodityId: commodity.id,
    status: 'ACTIVE',
    publishedAt: new Date(),
  });
  const requirement = await createTestRequirement({
    organisationId: buyer.organisation!.id,
    commodityId: commodity.id,
  });
  return { commodity, seller, buyer, listing, requirement };
}

const tap = (auth: string | null, type: string, id: string) =>
  send('post', '/contact-taps', auth, { type, id });
const count = (auth: string | null, type: string, id: string) =>
  send('get', `/contact-taps/count?type=${type}&id=${id}`, auth);
const admin = async () => authFor((await createTestUser({ systemRole: 'ADMIN' })).id);

describe('POST /contact-taps', () => {
  it('gives 401 without a login and saves nothing', async () => {
    const { listing } = await setup();

    const res = await tap(null, 'LISTING', listing.id);

    expect(res.status).toBe(401);
    expect(await prisma.contactTap.count()).toBe(0);
  });

  it('counts a tap on a listing, a requirement and a seller page', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    const stranger = await person(false);

    const a = await tap(stranger.auth, 'LISTING', listing.id);
    const b = await tap(stranger.auth, 'REQUIREMENT', requirement.id);
    const c = await tap(stranger.auth, 'SELLER', seller.organisation!.id);

    expect([a.status, b.status, c.status]).toEqual([200, 200, 200]);
    expect([a.body.data, b.body.data, c.body.data]).toEqual([
      { counted: true },
      { counted: true },
      { counted: true },
    ]);
    const rows = await prisma.contactTap.findMany({ orderBy: { createdAt: 'asc' } });
    expect(rows.map((r) => r.sourceType).sort()).toEqual(['LISTING', 'REQUIREMENT', 'SELLER']);
    expect(rows.every((r) => r.userId === stranger.user.id)).toBe(true);
    expect(buyer.organisation).not.toBeNull();
  });

  it('takes the person from the login, not from the body', async () => {
    const { listing } = await setup();
    const me = await person(false);
    const other = await person(false);

    await send('post', '/contact-taps', me.auth, {
      type: 'LISTING',
      id: listing.id,
      userId: other.user.id,
    });

    const row = await prisma.contactTap.findFirstOrThrow();
    expect(row.userId).toBe(me.user.id);
  });

  it('counts the same person and source once in 10 minutes, and again after that', async () => {
    const { listing } = await setup();
    const me = await person(false);

    const first = await tap(me.auth, 'LISTING', listing.id);
    const second = await tap(me.auth, 'LISTING', listing.id);

    expect(first.body.data.counted).toBe(true);
    expect(second.status).toBe(200);
    expect(second.body.data.counted).toBe(false);
    expect(await prisma.contactTap.count()).toBe(1);

    // The old tap is now older than 10 minutes.
    await prisma.contactTap.updateMany({
      data: { createdAt: new Date(Date.now() - COUNT_ONCE_MS - 1000) },
    });
    const third = await tap(me.auth, 'LISTING', listing.id);
    expect(third.body.data.counted).toBe(true);
    expect(await prisma.contactTap.count()).toBe(2);
  });

  it('counts two different people twice, and two different sources twice', async () => {
    const { listing, requirement } = await setup();
    const a = await person(false);
    const b = await person(false);

    await tap(a.auth, 'LISTING', listing.id);
    await tap(b.auth, 'LISTING', listing.id);
    await tap(a.auth, 'REQUIREMENT', requirement.id);

    expect(await prisma.contactTap.count()).toBe(3);
  });

  it('counts two taps at the same moment only once', async () => {
    const { listing } = await setup();
    const me = await person(false);

    const results = await Promise.all([
      tap(me.auth, 'LISTING', listing.id),
      tap(me.auth, 'LISTING', listing.id),
      tap(me.auth, 'LISTING', listing.id),
    ]);

    expect(results.filter((r) => r.body.data.counted).length).toBe(1);
    expect(await prisma.contactTap.count()).toBe(1);
  });

  it('does not count the owner tapping their own number', async () => {
    const { seller, listing } = await setup();

    const res = await tap(seller.auth, 'LISTING', listing.id);
    const res2 = await tap(seller.auth, 'SELLER', seller.organisation!.id);

    expect(res.body.data.counted).toBe(false);
    expect(res2.body.data.counted).toBe(false);
    expect(await prisma.contactTap.count()).toBe(0);
  });

  it.each(['PAUSED', 'CLOSED', 'EXPIRED'] as const)(
    'gives 404 for a requirement that is %s',
    async (status) => {
      const { buyer, commodity } = await setup();
      const me = await person(false);
      const hidden = await createTestRequirement({
        organisationId: buyer.organisation!.id,
        commodityId: commodity.id,
        status,
      });

      const res = await tap(me.auth, 'REQUIREMENT', hidden.id);

      expect(res.status).toBe(404);
      expect(await prisma.contactTap.count()).toBe(0);
    },
  );

  it.each(['DRAFT', 'CANCELLED', 'SOLD', 'EXPIRED'] as const)(
    'gives 404 for a listing that is %s',
    async (status) => {
      const { seller, commodity } = await setup();
      const me = await person(false);
      const hidden = await createTestListing({
        organisationId: seller.organisation!.id,
        commodityId: commodity.id,
        status,
      });

      expect((await tap(me.auth, 'LISTING', hidden.id)).status).toBe(404);
    },
  );

  it('gives 404 for a made-up id and for a business that is switched off', async () => {
    const { seller } = await setup();
    const me = await person(false);
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });

    expect((await tap(me.auth, 'LISTING', NO_ID)).status).toBe(404);
    expect((await tap(me.auth, 'SELLER', seller.organisation!.id)).status).toBe(404);
  });

  it('gives 400 for a wrong type, no id and a bad id', async () => {
    const me = await person(false);

    expect(
      (await send('post', '/contact-taps', me.auth, { type: 'ORDER', id: NO_ID })).status,
    ).toBe(400);
    expect((await send('post', '/contact-taps', me.auth, { type: 'LISTING' })).status).toBe(400);
    expect((await tap(me.auth, 'LISTING', 'abc')).status).toBe(400);
  });

  it('gives 401 to a disabled person', async () => {
    const { listing } = await setup();
    const me = await person(false);
    await prisma.user.update({ where: { id: me.user.id }, data: { isActive: false } });

    expect((await tap(me.auth, 'LISTING', listing.id)).status).toBe(401);
  });
});

describe('the database rule on contact taps', () => {
  it('refuses no source, two sources, and a source that does not match the type', async () => {
    const { listing, requirement } = await setup();
    const user = await createTestUser();
    const base = { userId: user.id };

    await expect(
      prisma.contactTap.create({ data: { ...base, sourceType: 'LISTING' } }),
    ).rejects.toThrow();
    await expect(
      prisma.contactTap.create({
        data: {
          ...base,
          sourceType: 'LISTING',
          listingId: listing.id,
          requirementId: requirement.id,
        },
      }),
    ).rejects.toThrow();
    await expect(
      prisma.contactTap.create({
        data: { ...base, sourceType: 'SELLER', listingId: listing.id },
      }),
    ).rejects.toThrow();
    expect(await prisma.contactTap.count()).toBe(0);
  });
});

describe('GET /contact-taps/count (the owner)', () => {
  it('gives the owner a number for a listing, a requirement and the business', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    const a = await person(false);
    const b = await person(false);
    await tap(a.auth, 'LISTING', listing.id);
    await tap(b.auth, 'LISTING', listing.id);
    await tap(a.auth, 'REQUIREMENT', requirement.id);
    await tap(a.auth, 'SELLER', seller.organisation!.id);

    const l = await count(seller.auth, 'LISTING', listing.id);
    const r = await count(buyer.auth, 'REQUIREMENT', requirement.id);
    const s = await count(seller.auth, 'SELLER', seller.organisation!.id);

    expect(l.body.data).toEqual({ count: 2 });
    expect(r.body.data).toEqual({ count: 1 });
    expect(s.body.data).toEqual({ count: 1 });
    // Only a number: no names, no ids of people.
    expect(JSON.stringify(l.body)).not.toContain(a.user.id);
    expect(JSON.stringify(l.body)).not.toContain(a.user.name);
  });

  it('counts the taps of a listing that is not open any more', async () => {
    const { seller, listing } = await setup();
    const a = await person(false);
    await tap(a.auth, 'LISTING', listing.id);
    await prisma.listing.update({ where: { id: listing.id }, data: { status: 'SOLD' } });

    expect((await count(seller.auth, 'LISTING', listing.id)).body.data).toEqual({ count: 1 });
  });

  it('gives 404 to anyone who is not the owner, and 401 to a visitor', async () => {
    const { buyer, listing } = await setup();
    const nobody = await person(false);

    expect((await count(buyer.auth, 'LISTING', listing.id)).status).toBe(404);
    expect((await count(nobody.auth, 'LISTING', listing.id)).status).toBe(404);
    expect((await count(null, 'LISTING', listing.id)).status).toBe(401);
    expect((await count(buyer.auth, 'LISTING', NO_ID)).status).toBe(404);
  });
});

describe('GET /contact-taps (admin)', () => {
  const list = (auth: string | null, query = '') => send('get', `/contact-taps${query}`, auth);

  it('gives 401 without a login and 403 to a normal user', async () => {
    const me = await person(false);

    expect((await list(null)).status).toBe(401);
    const res = await list(me.auth);
    expect(res.status).toBe(403);
    expect(res.body.data).toBeUndefined();
  });

  it('checks the role before the query (a bad query from a normal user is 403)', async () => {
    const me = await person(false);

    expect((await list(me.auth, '?page=0')).status).toBe(403);
  });

  it('lists newest first with the person and the source', async () => {
    const { seller, listing, requirement } = await setup();
    const a = await person(false);
    await tap(a.auth, 'LISTING', listing.id);
    await tap(a.auth, 'REQUIREMENT', requirement.id);
    await tap(a.auth, 'SELLER', seller.organisation!.id);

    const res = await list(await admin());

    expect(res.status).toBe(200);
    expect(res.body.data.map((t: { type: string }) => t.type)).toEqual([
      'SELLER',
      'REQUIREMENT',
      'LISTING',
    ]);
    const first = res.body.data[2];
    expect(first.user).toEqual({ id: a.user.id, name: a.user.name, phone: a.user.phone });
    expect(first.commodity).toMatchObject({ name: expect.any(String) });
    expect(first.business).toEqual({
      id: seller.organisation!.id,
      name: seller.organisation!.name,
    });
    expect(res.body.data[0].commodity).toBeNull();
    expect(res.body.meta).toMatchObject({ page: 1, total: 3 });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(tapsListResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('filters by type and by days (India time)', async () => {
    const { listing, requirement } = await setup();
    const a = await person(false);
    await tap(a.auth, 'LISTING', listing.id);
    await tap(a.auth, 'REQUIREMENT', requirement.id);
    // Put the listing tap on 5 January 2026, 23:30 India time = 18:00 UTC.
    await prisma.contactTap.updateMany({
      where: { sourceType: 'LISTING' },
      data: { createdAt: new Date('2026-01-05T18:00:00.000Z') },
    });
    const token = await admin();

    const byType = await list(token, '?type=REQUIREMENT');
    const insideDay = await list(token, '?from=2026-01-05&to=2026-01-05');
    const nextDay = await list(token, '?from=2026-01-06&to=2026-01-06');

    expect(byType.body.meta.total).toBe(1);
    expect(insideDay.body.data.map((t: { type: string }) => t.type)).toEqual(['LISTING']);
    expect(nextDay.body.data).toEqual([]);
  });

  it('gives 400 for a wrong type or a day that does not exist, and an empty page after the last', async () => {
    const token = await admin();

    expect((await list(token, '?type=ORDER')).status).toBe(400);
    expect((await list(token, '?from=2026-02-30')).status).toBe(400);
    const res = await list(token, '?page=9');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

describe('the documentation', () => {
  it('lists the three contact tap endpoints', () => {
    const paths = buildOpenApiDocument().paths ?? {};

    expect(paths['/api/v1/contact-taps']).toHaveProperty('post');
    expect(paths['/api/v1/contact-taps']).toHaveProperty('get');
    expect(paths['/api/v1/contact-taps/count']).toHaveProperty('get');
  });
});
