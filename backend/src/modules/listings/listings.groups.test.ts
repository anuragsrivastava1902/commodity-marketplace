import { describe, expect, it, vi } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing } from '../../../tests/helpers/factories';
import { details, makeMilk, makeWheat, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';
import { CLOSED_GROUP, OPEN_GROUP } from './listingStatus';

type Status = 'DRAFT' | 'ACTIVE' | 'PARTIALLY_FULFILLED' | 'SOLD' | 'EXPIRED' | 'CANCELLED';
const ALL: Status[] = ['DRAFT', 'ACTIVE', 'PARTIALLY_FULFILLED', 'SOLD', 'EXPIRED', 'CANCELLED'];

async function kit() {
  const milk = await makeMilk();
  return { ...milk, seller: await person() };
}
type Kit = Awaited<ReturnType<typeof kit>>;

// A listing in a status, with ONE history event at a chosen time (the closing time).
async function make(k: Kit, status: Status, closedAt?: string, commodityId = k.commodity.id) {
  const listing = await createTestListing({
    organisationId: k.seller.organisation!.id,
    commodityId,
    status,
  });
  await prisma.listingEvent.create({
    data: {
      listingId: listing.id,
      fromStatus: 'ACTIVE',
      toStatus: status,
      changedById: k.seller.user.id,
      createdAt: new Date(closedAt ?? '2026-01-01T00:00:00.000Z'),
    },
  });
  return listing;
}

const mine = (k: Kit, query: string) => send('get', `/listings/mine${query}`, k.seller.auth);
const idsOf = (res: { body: { data: { id: string }[] } }) => res.body.data.map((l) => l.id);

describe('the two groups', () => {
  it('put every status in exactly one group', () => {
    const together = [...OPEN_GROUP, ...CLOSED_GROUP];
    expect([...together].sort()).toEqual([...ALL].sort());
    expect(new Set(together).size).toBe(ALL.length);
  });
});

describe('GET /listings/mine?group= (P2.4-S1)', () => {
  it('open has Draft, Active and Partly sold; closed has Sold, Expired and Cancelled', async () => {
    const k = await kit();
    const byStatus = new Map<string, string>();
    for (const status of ALL) byStatus.set(status, (await make(k, status)).id);

    const open = idsOf(await mine(k, '?group=open'));
    const closed = idsOf(await mine(k, '?group=closed'));

    expect(open.sort()).toEqual(OPEN_GROUP.map((s) => byStatus.get(s)!).sort());
    expect(closed.sort()).toEqual(CLOSED_GROUP.map((s) => byStatus.get(s)!).sort());
  });

  it('the two groups together are everything, with the right totals', async () => {
    const k = await kit();
    for (const status of ALL) await make(k, status);

    const all = await mine(k, '');
    const open = await mine(k, '?group=open');
    const closed = await mine(k, '?group=closed');

    expect(open.body.meta.total + closed.body.meta.total).toBe(all.body.meta.total);
    expect([...idsOf(open), ...idsOf(closed)].sort()).toEqual(idsOf(all).sort());
  });

  it('gives 400 for group with status, and for a bad group', async () => {
    const k = await kit();

    const both = await mine(k, '?group=open&status=DRAFT');
    const bad = await mine(k, '?group=all');
    const empty = await mine(k, '?group=');

    expect(both.status).toBe(400);
    expect(details(both)).toContainEqual({ field: 'group', code: 'GROUP_WITH_STATUS' });
    expect(bad.status).toBe(400);
    expect(details(bad)).toContainEqual({ field: 'group', code: 'INVALID' });
    expect(empty.status).toBe(400);
  });

  it('never shows the listings of another business', async () => {
    const k = await kit();
    const other = await person();
    await make(k, 'SOLD');
    await createTestListing({
      organisationId: other.organisation!.id,
      commodityId: k.commodity.id,
      status: 'SOLD',
    });

    const closed = await mine(k, '?group=closed');

    expect(closed.body.data).toHaveLength(1);
    expect(closed.body.meta.total).toBe(1);
  });

  it('gives closedAt for Sold, Expired and Cancelled (the last status change), null for open ones', async () => {
    const k = await kit();
    const sold = await make(k, 'SOLD', '2026-03-01T10:00:00.000Z');
    const expired = await make(k, 'EXPIRED', '2026-03-02T10:00:00.000Z');
    const cancelled = await make(k, 'CANCELLED', '2026-03-03T10:00:00.000Z');
    await make(k, 'ACTIVE');
    // A later event wins.
    await prisma.listingEvent.create({
      data: {
        listingId: sold.id,
        fromStatus: 'ACTIVE',
        toStatus: 'SOLD',
        changedById: k.seller.user.id,
        createdAt: new Date('2026-03-05T08:00:00.000Z'),
      },
    });

    const all = await mine(k, '');
    const at = (id: string) =>
      all.body.data.find((l: { id: string }) => l.id === id).closedAt as string | null;

    expect(at(sold.id)).toBe('2026-03-05T08:00:00.000Z');
    expect(at(expired.id)).toBe('2026-03-02T10:00:00.000Z');
    expect(at(cancelled.id)).toBe('2026-03-03T10:00:00.000Z');
    expect(
      all.body.data.filter((l: { status: string }) => l.status === 'ACTIVE')[0].closedAt,
    ).toBeNull();
  });

  it('orders the closed group by closing time, newest closed first (not by creation)', async () => {
    const k = await kit();
    const a = await make(k, 'SOLD', '2026-03-03T00:00:00.000Z');
    const b = await make(k, 'CANCELLED', '2026-03-05T00:00:00.000Z');
    const c = await make(k, 'EXPIRED', '2026-03-01T00:00:00.000Z');

    const closed = await mine(k, '?group=closed');

    expect(idsOf(closed)).toEqual([b.id, a.id, c.id]);
  });

  it('pages the closed group in that order and keeps the total', async () => {
    const k = await kit();
    const made = [];
    for (let i = 1; i <= 5; i++) made.push(await make(k, 'SOLD', `2026-03-0${i}T00:00:00.000Z`));

    const p1 = await mine(k, '?group=closed&pageSize=2&page=1');
    const p3 = await mine(k, '?group=closed&pageSize=2&page=3');

    expect(idsOf(p1)).toEqual([made[4].id, made[3].id]);
    expect(idsOf(p3)).toEqual([made[0].id]);
    expect(p1.body.meta.total).toBe(5);
  });

  it('works with the commodity filter', async () => {
    const k = await kit();
    const { commodity: wheat } = await makeWheat();
    const milk = await make(k, 'SOLD');
    await make(k, 'SOLD', undefined, wheat.id);

    const res = await mine(k, `?group=closed&commodityId=${k.commodity.id}`);

    expect(idsOf(res)).toEqual([milk.id]);
    expect(res.body.meta.total).toBe(1);
  });

  it('a person with no business gets an empty list', async () => {
    const nobody = await person(false);
    const res = await send('get', '/listings/mine?group=closed', nobody.auth);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('reads the closing times of a page of 12 with ONE query, and none when nothing is closed', async () => {
    const k = await kit();
    for (let i = 0; i < 12; i++)
      await make(k, 'SOLD', `2026-03-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`);
    const spy = vi.spyOn(prisma.listingEvent, 'groupBy');

    const closed = await mine(k, '?group=closed&pageSize=12');
    expect(closed.body.data).toHaveLength(12);
    expect(spy).toHaveBeenCalledTimes(1);

    spy.mockClear();
    for (const l of await prisma.listing.findMany()) {
      await prisma.listing.update({ where: { id: l.id }, data: { status: 'ACTIVE' } });
    }
    await mine(k, '?pageSize=12');
    expect(spy).toHaveBeenCalledTimes(0);
    spy.mockRestore();
  });

  it('the owner sees closedAt on one closed listing too, and Swagger documents group', async () => {
    const k = await kit();
    const sold = await make(k, 'SOLD', '2026-03-01T10:00:00.000Z');

    const one = await send('get', `/listings/${sold.id}`, k.seller.auth);

    expect(one.body.data.listing.closedAt).toBe('2026-03-01T10:00:00.000Z');
    const params = (buildOpenApiDocument().paths['/api/v1/listings/mine']?.get?.parameters ??
      []) as { name: string }[];
    expect(params.map((p) => p.name)).toContain('group');
  });
});
