import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { expireListings } from '../../jobs/expireListings';
import { addDays, todayInIndia } from '../../utils/today';
import { details, makeMilk, NO_ID, person, send } from '../../../tests/helpers/listings';
import { createTestListing } from '../../../tests/helpers/factories';

const today = () => todayInIndia();
const day = (offset: number) => addDays(today(), offset);
const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

async function seller() {
  const milk = await makeMilk();
  return { ...milk, seller: await person() };
}
type Kit = Awaited<ReturnType<typeof seller>>;

const body = (kit: Kit, extra: object = {}) => ({
  commodityId: kit.commodity.id,
  quantity: 100,
  pricePerUnit: 50,
  attributes: [{ key: 'fat_percent', value: 4.5 }],
  ...extra,
});

async function post(kit: Kit, extra: object = {}) {
  return send('post', '/listings', kit.seller.auth, body(kit, extra));
}

// Milk needs a Fat % value, so a renew (which checks the values again) can pass.
async function withFat(kit: Kit, listing: Promise<{ id: string }>) {
  const made = await listing;
  await prisma.listingAttribute.create({
    data: { listingId: made.id, attributeId: kit.fat.id, numberValue: 4.5 },
  });
  return listing;
}

// An Active listing in the database with a given end date (for the job and the marketplace).
function active(
  kit: Kit,
  availableUntil: string | null,
  status: 'ACTIVE' | 'PARTIALLY_FULFILLED' = 'ACTIVE',
) {
  return withFat(
    kit,
    createTestListing({
      organisationId: kit.seller.organisation!.id,
      commodityId: kit.commodity.id,
      status,
      publishedAt: new Date(),
      availableUntil: availableUntil ? asDate(availableUntil) : null,
    }),
  );
}

const events = (id: string) =>
  prisma.listingEvent.findMany({
    where: { listingId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

describe('availableUntil on create (P2.3-S1)', () => {
  it('has no date by default, and the shape has the field', async () => {
    const kit = await seller();
    const res = await post(kit);

    expect(res.status).toBe(201);
    expect(res.body.data.listing).toHaveProperty('availableUntil', null);
  });

  it('saves a date, and today and 365 days ahead are allowed', async () => {
    const kit = await seller();
    for (const d of [day(10), today(), day(365)]) {
      const res = await post(kit, { availableUntil: d });
      expect(res.status, d).toBe(201);
      expect(res.body.data.listing.availableUntil).toBe(d);
    }
  });

  it('gives 400 for yesterday (DATE_IN_PAST) and for 366 days (DATE_TOO_FAR)', async () => {
    const kit = await seller();

    const past = await post(kit, { availableUntil: day(-1) });
    const far = await post(kit, { availableUntil: day(366) });

    expect(past.status).toBe(400);
    expect(details(past)).toContainEqual({ field: 'availableUntil', code: 'DATE_IN_PAST' });
    expect(far.status).toBe(400);
    expect(details(far)).toContainEqual({ field: 'availableUntil', code: 'DATE_TOO_FAR' });
    expect(await prisma.listing.count()).toBe(0);
  });

  it.each(['25-12-2026', '2026-02-30', 'tomorrow', '2026-1-5', 20261225, ''])(
    'gives 400 INVALID for the bad value %j',
    async (value) => {
      const kit = await seller();
      const res = await post(kit, { availableUntil: value });

      expect(res.status).toBe(400);
      expect(details(res)).toContainEqual({ field: 'availableUntil', code: 'INVALID' });
    },
  );

  it('treats null on create as no date', async () => {
    const kit = await seller();
    const res = await post(kit, { availableUntil: null });

    expect(res.status).toBe(201);
    expect(res.body.data.listing.availableUntil).toBeNull();
  });
});

describe('availableUntil on edit (P2.3-S1)', () => {
  it('sets, changes and removes the date on a Draft and on an Active listing, with no event', async () => {
    const kit = await seller();
    const id = (await post(kit)).body.data.listing.id as string;
    const put = (b: object) => send('put', `/listings/${id}`, kit.seller.auth, b);

    expect((await put({ availableUntil: day(5) })).body.data.listing.availableUntil).toBe(day(5));
    expect((await put({ availableUntil: null })).body.data.listing.availableUntil).toBeNull();
    await send('post', `/listings/${id}/publish`, kit.seller.auth);
    expect((await put({ availableUntil: day(9) })).body.data.listing.availableUntil).toBe(day(9));
    expect((await put({ availableUntil: null })).body.data.listing.availableUntil).toBeNull();

    // Only the publish event exists besides the first one: a date is not a status.
    expect((await events(id)).map((e) => e.toStatus)).toEqual(['DRAFT', 'ACTIVE']);
  });

  it('refuses a past date, a far date, and keeps the old date', async () => {
    const kit = await seller();
    const id = (await post(kit, { availableUntil: day(3) })).body.data.listing.id as string;

    const past = await send('put', `/listings/${id}`, kit.seller.auth, { availableUntil: day(-1) });
    const far = await send('put', `/listings/${id}`, kit.seller.auth, { availableUntil: day(400) });

    expect(details(past)).toContainEqual({ field: 'availableUntil', code: 'DATE_IN_PAST' });
    expect(details(far)).toContainEqual({ field: 'availableUntil', code: 'DATE_TOO_FAR' });
    const row = await prisma.listing.findUniqueOrThrow({ where: { id } });
    expect(row.availableUntil?.toISOString().slice(0, 10)).toBe(day(3));
  });

  it('does not change the date of a Cancelled or Expired listing', async () => {
    const kit = await seller();
    const cancelled = (await post(kit)).body.data.listing.id as string;
    await send('post', `/listings/${cancelled}/cancel`, kit.seller.auth);
    const expired = await active(kit, day(-2));
    await expireListings();

    for (const id of [cancelled, expired.id]) {
      const res = await send('put', `/listings/${id}`, kit.seller.auth, { availableUntil: day(4) });
      expect(res.status).toBe(409);
      expect(details(res)).toContainEqual(
        expect.objectContaining({ code: 'LISTING_NOT_EDITABLE' }),
      );
    }
  });

  it('publish refuses a draft whose date has passed in the meantime', async () => {
    const kit = await seller();
    const id = (await post(kit, { availableUntil: day(2) })).body.data.listing.id as string;
    await prisma.listing.update({ where: { id }, data: { availableUntil: asDate(day(-1)) } });

    const res = await send('post', `/listings/${id}/publish`, kit.seller.auth);

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'availableUntil', code: 'DATE_IN_PAST' });
  });
});

describe('hidden at once, and the job (P2.3-S2)', () => {
  it('hides a listing from buyers when its date passed, even before the job ran', async () => {
    const kit = await seller();
    const open = await active(kit, day(1));
    const old = await active(kit, day(-1));
    const last = await active(kit, today());

    const list = await send('get', '/listings', null);
    const one = await send('get', `/listings/${old.id}`, null);

    expect(list.body.data.map((l: { id: string }) => l.id).sort()).toEqual(
      [open.id, last.id].sort(),
    );
    expect(one.status).toBe(404);
    // Still Active in the database: only the job changes the status.
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: old.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('keeps the seller count and the seller list in step with it', async () => {
    const kit = await seller();
    await active(kit, day(-1));
    await active(kit, today());
    const orgId = kit.seller.organisation!.id;

    const page = await send('get', `/sellers/${orgId}`, null);
    const list = await send('get', `/listings?sellerId=${orgId}`, null);

    expect(page.body.data.seller.openListingsCount).toBe(1);
    expect(list.body.meta.total).toBe(1);
  });

  it('the owner still sees an expired-by-date listing', async () => {
    const kit = await seller();
    const old = await active(kit, day(-1));

    const res = await send('get', `/listings/${old.id}`, kit.seller.auth);

    expect(res.status).toBe(200);
  });

  it('expires a listing with a past date, with one event by the system', async () => {
    const kit = await seller();
    const old = await active(kit, day(-1));

    const count = await expireListings();

    expect(count).toBe(1);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: old.id } })).status).toBe(
      'EXPIRED',
    );
    const list = await events(old.id);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ fromStatus: 'ACTIVE', toStatus: 'EXPIRED', changedById: null });
    const history = await send('get', `/listings/${old.id}/history`, kit.seller.auth);
    expect(history.body.data.events[0]).toMatchObject({ toStatus: 'EXPIRED', changedBy: null });
  });

  it('expires a Partly sold listing too', async () => {
    const kit = await seller();
    const old = await active(kit, day(-3), 'PARTIALLY_FULFILLED');

    await expireListings();

    expect(
      (await prisma.listingEvent.findFirstOrThrow({ where: { listingId: old.id } })).fromStatus,
    ).toBe('PARTIALLY_FULFILLED');
  });

  it('does not expire today, a future date or no date', async () => {
    const kit = await seller();
    await active(kit, today());
    await active(kit, day(7));
    await active(kit, null);

    expect(await expireListings()).toBe(0);
    expect(await prisma.listingEvent.count()).toBe(0);
  });

  it('expires "today" only after midnight India time (23:59 vs 00:00 IST)', async () => {
    const kit = await seller();
    const l = await active(kit, '2026-12-24');

    expect(await expireListings(new Date('2026-12-24T18:29:59.000Z'))).toBe(0);
    expect(await expireListings(new Date('2026-12-24T18:30:00.000Z'))).toBe(1);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id: l.id } })).status).toBe(
      'EXPIRED',
    );
  });

  it('never touches Draft, Cancelled, Sold or Expired listings', async () => {
    const kit = await seller();
    for (const status of ['DRAFT', 'CANCELLED', 'SOLD', 'EXPIRED'] as const) {
      await createTestListing({
        organisationId: kit.seller.organisation!.id,
        commodityId: kit.commodity.id,
        status,
        availableUntil: asDate(day(-5)),
      });
    }

    expect(await expireListings()).toBe(0);
    expect(await prisma.listingEvent.count()).toBe(0);
  });

  it('changes nothing the second time, and two runs at once give one event', async () => {
    const kit = await seller();
    const old = await active(kit, day(-1));

    const results = await Promise.all([expireListings(), expireListings(), expireListings()]);

    expect(results.reduce((a, b) => a + b, 0)).toBe(1);
    expect(await events(old.id)).toHaveLength(1);
    expect(await expireListings()).toBe(0);
  });
});

describe('renew (P2.3-S3)', () => {
  async function expired(kit: Kit) {
    const l = await active(kit, day(-1));
    await expireListings();
    return l.id;
  }
  const renew = (kit: Kit, id: string, b: object | null = { availableUntil: day(30) }) =>
    send('post', `/listings/${id}/renew`, kit.seller.auth, b ?? undefined);

  it('puts an expired listing back: Active, new date, new publishedAt, back in the marketplace', async () => {
    const kit = await seller();
    const id = await expired(kit);
    expect((await send('get', '/listings', null)).body.data).toHaveLength(0);
    const before = Date.now();

    const res = await renew(kit, id);

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({ status: 'ACTIVE', availableUntil: day(30) });
    expect(new Date(res.body.data.listing.publishedAt).getTime()).toBeGreaterThanOrEqual(
      before - 1000,
    );
    expect(
      (await send('get', '/listings', null)).body.data.map((l: { id: string }) => l.id),
    ).toEqual([id]);
  });

  it('writes the history Expired then Active, the first by the system and the second by the owner', async () => {
    const kit = await seller();
    const id = await expired(kit);
    await renew(kit, id);

    const list = await events(id);

    expect(list.map((e) => `${e.fromStatus}>${e.toStatus}`)).toEqual([
      'ACTIVE>EXPIRED',
      'EXPIRED>ACTIVE',
    ]);
    expect(list[0].changedById).toBeNull();
    expect(list[1].changedById).toBe(kit.seller.user.id);
  });

  it('gives 409 INVALID_STATUS_CHANGE from every status except Expired', async () => {
    const kit = await seller();
    for (const status of ['DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED', 'SOLD', 'CANCELLED'] as const) {
      const l = await createTestListing({
        organisationId: kit.seller.organisation!.id,
        commodityId: kit.commodity.id,
        status,
      });
      const res = await renew(kit, l.id);
      expect(res.status, status).toBe(409);
      expect(details(res)).toContainEqual(
        expect.objectContaining({ code: 'INVALID_STATUS_CHANGE' }),
      );
      expect((await prisma.listing.findUniqueOrThrow({ where: { id: l.id } })).status).toBe(status);
    }
  });

  it('publish and cancel do not work on an Expired listing', async () => {
    const kit = await seller();
    const id = await expired(kit);

    const publish = await send('post', `/listings/${id}/publish`, kit.seller.auth);
    const cancel = await send('post', `/listings/${id}/cancel`, kit.seller.auth);

    expect(publish.status).toBe(409);
    expect(cancel.status).toBe(409);
  });

  it('gives 404 for another business, a person with no business and a made-up id; 401 without login', async () => {
    const kit = await seller();
    const id = await expired(kit);
    const other = await person();
    const nobody = await person(false);
    const b = { availableUntil: day(30) };

    expect((await send('post', `/listings/${id}/renew`, other.auth, b)).status).toBe(404);
    expect((await send('post', `/listings/${id}/renew`, nobody.auth, b)).status).toBe(404);
    expect((await send('post', `/listings/${NO_ID}/renew`, kit.seller.auth, b)).status).toBe(404);
    expect((await send('post', `/listings/${id}/renew`, null, b)).status).toBe(401);
    expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe('EXPIRED');
  });

  it('needs a date, and checks it: missing, bad, past, too far', async () => {
    const kit = await seller();
    const id = await expired(kit);

    const missing = await renew(kit, id, {});
    const bad = await renew(kit, id, { availableUntil: 'soon' });
    const nul = await renew(kit, id, { availableUntil: null });
    const past = await renew(kit, id, { availableUntil: day(-1) });
    const far = await renew(kit, id, { availableUntil: day(366) });

    expect(missing.status).toBe(400);
    expect(bad.status).toBe(400);
    expect(nul.status).toBe(400);
    expect(details(past)).toContainEqual({ field: 'availableUntil', code: 'DATE_IN_PAST' });
    expect(details(far)).toContainEqual({ field: 'availableUntil', code: 'DATE_TOO_FAR' });
    expect((await prisma.listing.findUniqueOrThrow({ where: { id } })).status).toBe('EXPIRED');
  });

  it('gives 400 COMMODITY_INACTIVE when the commodity is switched off, and 403 when the business is', async () => {
    const kit = await seller();
    const id = await expired(kit);
    await prisma.commodity.update({ where: { id: kit.commodity.id }, data: { isActive: false } });

    const off = await renew(kit, id);
    await prisma.commodity.update({ where: { id: kit.commodity.id }, data: { isActive: true } });
    await prisma.organisation.update({
      where: { id: kit.seller.organisation!.id },
      data: { isActive: false },
    });
    const noBusiness = await renew(kit, id);

    expect(off.status).toBe(400);
    expect(details(off)).toContainEqual({ field: 'commodityId', code: 'COMMODITY_INACTIVE' });
    expect(noBusiness.status).toBe(403);
  });

  it('two renews at the same time give one success and one event', async () => {
    const kit = await seller();
    const id = await expired(kit);

    const results = await Promise.all([renew(kit, id), renew(kit, id), renew(kit, id)]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await events(id)).filter((e) => e.toStatus === 'ACTIVE')).toHaveLength(1);
  });
});
