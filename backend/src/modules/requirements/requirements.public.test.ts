import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../../config/prisma';
import {
  createTestListing,
  createTestLocation,
  createTestRequirement,
} from '../../../tests/helpers/factories';
import { NO_ID, details, makeMilk, makeWheat, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';
import { addDays, todayInIndia } from '../../utils/today';

const day = (n: number) => addDays(todayInIndia(), n);
const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

// A small place tree: two districts under one state, with blocks and villages.
async function tree() {
  const state = await createTestLocation({ type: 'STATE' });
  const d1 = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
  const d2 = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
  const b1 = await createTestLocation({ type: 'BLOCK', parentId: d1.id });
  const b2 = await createTestLocation({ type: 'BLOCK', parentId: d2.id });
  const v1 = await createTestLocation({ type: 'VILLAGE', parentId: b1.id });
  const v1b = await createTestLocation({ type: 'VILLAGE', parentId: b1.id });
  const v2 = await createTestLocation({ type: 'VILLAGE', parentId: b2.id });
  return { state, d1, d2, b1, b2, v1, v1b, v2 };
}

async function kit() {
  const milk = await makeMilk();
  return { ...milk, ...(await tree()), buyer: await person() };
}
type Kit = Awaited<ReturnType<typeof kit>>;
type Make = Parameters<typeof createTestRequirement>[0];

const make = (k: Kit, extra: Make = {}) =>
  createTestRequirement({
    organisationId: k.buyer.organisation!.id,
    commodityId: k.commodity.id,
    locationId: k.d1.id,
    ...extra,
  });
const list = (q = '', auth: string | null = null) => send('get', `/requirements${q}`, auth);
const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((r) => r.id);

describe('GET /requirements (public)', () => {
  it('shows only open requirements, to a visitor, newest posted first', async () => {
    const k = await kit();
    const old = await make(k, { postedAt: new Date('2026-01-01T00:00:00Z') });
    const fresh = await make(k, { postedAt: new Date('2026-02-01T00:00:00Z') });
    const today = await make(k, {
      validUntil: asDate(day(0)),
      postedAt: new Date('2026-01-15T00:00:00Z'),
    });

    const res = await list();

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([fresh.id, today.id, old.id]);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 3 });
  });

  it('hides every other case: Paused, Closed, Expired, date passed, business off, commodity off', async () => {
    const k = await kit();
    const open = await make(k);
    await make(k, { status: 'PAUSED' });
    await make(k, { status: 'CLOSED' });
    await make(k, { status: 'EXPIRED' });
    await make(k, { validUntil: asDate(day(-1)) }); // still Active in the database
    const off = await person(true, { isActive: false });
    await createTestRequirement({
      organisationId: off.organisation!.id,
      commodityId: k.commodity.id,
    });
    const { commodity: wheat } = await makeWheat();
    await prisma.commodity.update({ where: { id: wheat.id }, data: { isActive: false } });
    await createTestRequirement({
      organisationId: k.buyer.organisation!.id,
      commodityId: wheat.id,
    });

    const res = await list();

    expect(ids(res)).toEqual([open.id]);
    expect(res.body.meta.total).toBe(1);
  });

  it('has the right shape: no id of a person, no history, phone null for a visitor', async () => {
    const k = await kit();
    const r = await make(k, { expectedPricePerUnit: 55, description: 'note' });
    await prisma.buyRequirementAttribute.create({
      data: { requirementId: r.id, attributeId: k.fat.id, minValue: 6.5, acceptedChoices: [] },
    });
    await prisma.buyRequirementAttribute.create({
      data: { requirementId: r.id, attributeId: k.kind.id, acceptedChoices: ['buffalo'] },
    });

    const res = await list();
    const item = res.body.data[0];

    expect(Object.keys(item).sort()).toEqual(
      [
        'buyer',
        'commodity',
        'description',
        'expectedPricePerUnit',
        'frequency',
        'id',
        'isMine',
        'location',
        'postedAt',
        'qualityRequirements',
        'quantity',
        'status',
        'unit',
        'validUntil',
      ].sort(),
    );
    expect(Object.keys(item.buyer).sort()).toEqual([
      'businessType',
      'id',
      'location',
      'name',
      'phone',
    ]);
    expect(item.buyer.phone).toBeNull();
    expect(item.isMine).toBe(false);
    expect(item.qualityRequirements[0]).toMatchObject({ key: 'fat_percent', min: 6.5, max: null });
    expect(item.qualityRequirements[1]).toMatchObject({
      key: 'milk_type',
      accepted: [{ value: 'buffalo', label: 'Buffalo', labelHi: null }],
    });
    const text = JSON.stringify(res.body);
    expect(text).not.toContain(k.buyer.organisation!.phone);
    expect(text).not.toContain(k.buyer.user.id);
    expect(item).not.toHaveProperty('events');
  });

  it('gives the buyer phone to any logged-in person, and says isMine for the owner', async () => {
    const k = await kit();
    await make(k);
    const stranger = await person(false);

    const asStranger = await list('', stranger.auth);
    const asOwner = await list('', k.buyer.auth);

    expect(asStranger.body.data[0].buyer.phone).toBe(k.buyer.organisation!.phone);
    expect(asStranger.body.data[0].isMine).toBe(false);
    expect(asOwner.body.data[0].isMine).toBe(true);
    expect((await list('', 'Bearer nope')).status).toBe(401);
  });

  it('filters by commodity, frequency, minQuantity and buyer, alone and together', async () => {
    const k = await kit();
    const { commodity: wheat } = await makeWheat();
    const other = await person();
    const a = await make(k, { frequency: 'DAILY', quantity: 500 });
    const b = await make(k, { frequency: 'WEEKLY', quantity: 100 });
    const c = await make(k, { commodityId: wheat.id, frequency: 'DAILY', quantity: 900 });
    const d = await createTestRequirement({
      organisationId: other.organisation!.id,
      commodityId: k.commodity.id,
      frequency: 'DAILY',
      quantity: 500,
    });
    const sort = (res: { body: { data: { id: string }[] } }) => ids(res).sort();

    expect(sort(await list(`?commodityId=${k.commodity.id}`))).toEqual([a.id, b.id, d.id].sort());
    expect(sort(await list('?frequency=WEEKLY'))).toEqual([b.id]);
    expect(sort(await list('?minQuantity=500'))).toEqual([a.id, c.id, d.id].sort());
    expect(sort(await list('?minQuantity=500.5'))).toEqual([c.id]);
    expect(sort(await list(`?buyerId=${other.organisation!.id}`))).toEqual([d.id]);
    expect(
      sort(
        await list(
          `?commodityId=${k.commodity.id}&frequency=DAILY&minQuantity=500&buyerId=${k.buyer.organisation!.id}`,
        ),
      ),
    ).toEqual([a.id]);
    expect(ids(await list(`?buyerId=${NO_ID}`))).toEqual([]);
  });

  it('gives 400 for bad filter values', async () => {
    const bad = [
      ['commodityId=abc', 'commodityId'],
      ['locationId=abc', 'locationId'],
      ['buyerId=abc', 'buyerId'],
      ['frequency=HOURLY', 'frequency'],
      ['minQuantity=abc', 'minQuantity'],
      ['minQuantity=-1', 'minQuantity'],
      ['minQuantity=1.2345', 'minQuantity'],
      ['minQuantity=', 'minQuantity'],
      ['pageSize=0', 'pageSize'],
      ['pageSize=51', 'pageSize'],
    ];
    for (const [q, field] of bad) {
      const res = await list(`?${q}`);
      expect(res.status, q).toBe(400);
      expect(
        details(res).map((d: { field: string }) => d.field),
        q,
      ).toContain(field);
    }
  });

  it('pages with Show more style paging', async () => {
    const k = await kit();
    for (let i = 0; i < 5; i++) await make(k);
    const res = await list('?pageSize=2&page=3');

    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 3, pageSize: 2, total: 5 });
  });

  it('reads the place paths of a page of 12 with ONE query', async () => {
    const k = await kit();
    for (let i = 0; i < 12; i++) await make(k, { locationId: i % 2 ? k.v1.id : k.d2.id });
    const spy = vi.spyOn(prisma, '$queryRaw');

    const res = await list('?pageSize=12');

    expect(res.body.data).toHaveLength(12);
    expect(spy).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('never shows supply in the demand list, or demand in the supply list', async () => {
    const k = await kit();
    const r = await make(k);
    const listing = await createTestListing({
      organisationId: k.buyer.organisation!.id,
      commodityId: k.commodity.id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });

    const demand = await list();
    const supply = await send('get', '/listings', null);

    expect(ids(demand)).toEqual([r.id]);
    expect(ids(supply)).toEqual([listing.id]);
    expect(ids(demand)).not.toContain(listing.id);
    expect(ids(supply)).not.toContain(r.id);
  });
});

describe('place matching goes both ways (decision 11)', () => {
  async function setup() {
    const k = await kit();
    const at = (locationId: string) => make(k, { locationId });
    return {
      k,
      state: await at(k.state.id),
      d1: await at(k.d1.id),
      d2: await at(k.d2.id),
      b1: await at(k.b1.id),
      v1: await at(k.v1.id),
      v1b: await at(k.v1b.id),
      v2: await at(k.v2.id),
    };
  }
  const found = async (placeId: string) => ids(await list(`?locationId=${placeId}`)).sort();
  const want = (...rs: { id: string }[]) => rs.map((r) => r.id).sort();

  it('a seller in a VILLAGE finds that village, its block, district and state', async () => {
    const s = await setup();
    expect(await found(s.k.v1.id)).toEqual(want(s.v1, s.b1, s.d1, s.state));
  });

  it('a seller picking a BLOCK finds its villages and the places above it', async () => {
    const s = await setup();
    expect(await found(s.k.b1.id)).toEqual(want(s.b1, s.v1, s.v1b, s.d1, s.state));
  });

  it('a seller picking a DISTRICT finds everything inside it and the state', async () => {
    const s = await setup();
    expect(await found(s.k.d1.id)).toEqual(want(s.d1, s.b1, s.v1, s.v1b, s.state));
    expect(await found(s.k.d2.id)).toEqual(want(s.d2, s.v2, s.state));
  });

  it('a seller picking the STATE finds all of them', async () => {
    const s = await setup();
    expect(await found(s.k.state.id)).toEqual(want(s.state, s.d1, s.d2, s.b1, s.v1, s.v1b, s.v2));
  });

  it('gives an empty list for a place with nothing, and for a made-up place', async () => {
    const k = await kit();
    await make(k, { locationId: k.d1.id });
    expect(ids(await list(`?locationId=${k.v2.id}`))).toEqual([]);
    expect(ids(await list(`?locationId=${NO_ID}`))).toEqual([]);
  });

  it('works together with the other filters and a hidden one stays hidden', async () => {
    const s = await setup();
    await prisma.buyRequirement.update({ where: { id: s.v1.id }, data: { status: 'PAUSED' } });
    await prisma.buyRequirement.update({ where: { id: s.d1.id }, data: { frequency: 'WEEKLY' } });

    const res = await list(`?locationId=${s.k.v1.id}&frequency=DAILY`);

    expect(ids(res).sort()).toEqual(want(s.b1, s.state));
  });
});

describe('GET /requirements/:id (public)', () => {
  it('shows an open requirement to a visitor with no phone, and with the phone when logged in', async () => {
    const k = await kit();
    const r = await make(k);
    const stranger = await person(false);

    const visitor = await send('get', `/requirements/${r.id}`, null);
    const loggedIn = await send('get', `/requirements/${r.id}`, stranger.auth);

    expect(visitor.status).toBe(200);
    expect(visitor.body.data.requirement.buyer.phone).toBeNull();
    expect(JSON.stringify(visitor.body)).not.toContain(k.buyer.organisation!.phone);
    expect(loggedIn.body.data.requirement.buyer.phone).toBe(k.buyer.organisation!.phone);
    expect((await send('get', `/requirements/${r.id}`, 'Bearer nope')).status).toBe(401);
  });

  it('a hidden one and a made-up id give the SAME 404 body; the owner sees every status', async () => {
    const k = await kit();
    const missing = await send('get', `/requirements/${NO_ID}`, null);
    const hidden: string[] = [];
    for (const extra of [
      { status: 'PAUSED' as const },
      { status: 'CLOSED' as const },
      { status: 'EXPIRED' as const },
      { validUntil: asDate(day(-1)) },
    ]) {
      hidden.push((await make(k, extra)).id);
    }

    for (const id of hidden) {
      const res = await send('get', `/requirements/${id}`, null);
      expect(res.status).toBe(404);
      expect(res.body).toEqual(missing.body);
      expect((await send('get', `/requirements/${id}`, k.buyer.auth)).status).toBe(200);
    }
    const other = await person();
    expect((await send('get', `/requirements/${hidden[0]}`, other.auth)).status).toBe(404);
    expect((await send('get', '/requirements/abc', null)).status).toBe(400);
  });

  it('is 404 for a requirement of a switched-off business or commodity, except for the owner', async () => {
    const k = await kit();
    const r = await make(k);
    await prisma.commodity.update({ where: { id: k.commodity.id }, data: { isActive: false } });
    expect((await send('get', `/requirements/${r.id}`, null)).status).toBe(404);
    await prisma.commodity.update({ where: { id: k.commodity.id }, data: { isActive: true } });
    await prisma.organisation.update({
      where: { id: k.buyer.organisation!.id },
      data: { isActive: false },
    });
    expect((await send('get', `/requirements/${r.id}`, null)).status).toBe(404);
  });
});

describe('Swagger for requirements', () => {
  it('documents every endpoint and the business rule', () => {
    const doc = buildOpenApiDocument();
    const paths = Object.keys(doc.paths).filter((p) => p.includes('/requirements'));

    expect(paths.sort()).toEqual([
      '/api/v1/requirements',
      '/api/v1/requirements/mine',
      '/api/v1/requirements/{id}',
      '/api/v1/requirements/{id}/close',
      '/api/v1/requirements/{id}/history',
      '/api/v1/requirements/{id}/pause',
      '/api/v1/requirements/{id}/renew',
      '/api/v1/requirements/{id}/resume',
    ]);
    const get = doc.paths['/api/v1/requirements']?.get;
    expect(get?.security).toEqual([{}, { bearerAuth: [] }]);
    expect(get?.description).toContain('NOT an order');
    expect(doc.paths['/api/v1/requirements']?.post?.description).toContain('NOT an order');
  });
});
