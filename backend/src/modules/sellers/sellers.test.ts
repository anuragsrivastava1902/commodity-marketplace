import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing } from '../../../tests/helpers/factories';
import { NO_ID, details, makeMilk, makeWheat, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';

type Status = 'DRAFT' | 'ACTIVE' | 'CANCELLED' | 'SOLD' | 'EXPIRED' | 'PARTIALLY_FULFILLED';
const day = (n: number) => new Date(Date.UTC(2026, 0, n));
const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((l) => l.id);

function listing(organisationId: string, commodityId: string, status: Status = 'ACTIVE', d = 1) {
  return createTestListing({
    organisationId,
    commodityId,
    status,
    publishedAt: status === 'ACTIVE' || status === 'PARTIALLY_FULFILLED' ? day(d) : null,
  });
}

describe('GET /sellers/:id (public)', () => {
  it('gives a visitor the business, its place and the count, with no phone', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(true, { name: 'Shree Ram Dairy', businessType: 'DAIRY' });
    await listing(seller.organisation!.id, commodity.id);

    const res = await send('get', `/sellers/${seller.organisation!.id}`, null);

    expect(res.status).toBe(200);
    const body = res.body.data.seller;
    expect(Object.keys(body).sort()).toEqual([
      'businessType',
      'id',
      'isMine',
      'location',
      'memberSince',
      'name',
      'openListingsCount',
      'phone',
    ]);
    expect(body).toMatchObject({
      id: seller.organisation!.id,
      name: 'Shree Ram Dairy',
      businessType: 'DAIRY',
      phone: null,
      isMine: false,
      openListingsCount: 1,
    });
    expect(body.memberSince).toBe(seller.organisation!.createdAt.toISOString());
    expect(body.location.path.map((p: { type: string }) => p.type)).toEqual([
      'STATE',
      'DISTRICT',
      'BLOCK',
      'VILLAGE',
    ]);
    expect(body.location.type).toBe('VILLAGE');
    // The phone is not in the answer at all, and no id of a person is.
    expect(JSON.stringify(res.body)).not.toContain(seller.organisation!.phone);
    expect(JSON.stringify(res.body)).not.toContain(seller.user.id);
  });

  it('gives the phone to a logged-in person (any person, not only a business)', async () => {
    const seller = await person(true);
    const buyer = await person(false);

    const res = await send('get', `/sellers/${seller.organisation!.id}`, buyer.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.seller.phone).toBe(seller.organisation!.phone);
    expect(res.body.data.seller.isMine).toBe(false);
  });

  it('says isMine for the owner, and shows the owner the same page', async () => {
    const seller = await person(true);

    const res = await send('get', `/sellers/${seller.organisation!.id}`, seller.auth);

    expect(res.body.data.seller.isMine).toBe(true);
    expect(res.body.data.seller.phone).toBe(seller.organisation!.phone);
  });

  it('counts only the listings that are open for sale (the marketplace rule)', async () => {
    const { commodity } = await makeMilk();
    const { commodity: wheat } = await makeWheat();
    const seller = await person(true);
    const other = await person(true);
    const org = seller.organisation!.id;
    await listing(org, commodity.id, 'ACTIVE');
    await listing(org, commodity.id, 'PARTIALLY_FULFILLED');
    await listing(org, wheat.id, 'ACTIVE');
    for (const status of ['DRAFT', 'CANCELLED', 'SOLD', 'EXPIRED'] as const) {
      await listing(org, commodity.id, status);
    }
    await listing(other.organisation!.id, commodity.id, 'ACTIVE');
    // A listing of a commodity that is switched off is not open.
    await prisma.commodity.update({ where: { id: wheat.id }, data: { isActive: false } });

    const res = await send('get', `/sellers/${org}`, null);

    expect(res.body.data.seller.openListingsCount).toBe(2);
    // The same number as the list on the seller page.
    const list = await send('get', `/listings?sellerId=${org}`, null);
    expect(list.body.meta.total).toBe(2);
  });

  it('shows 0 for a seller with no open listing, and is still found', async () => {
    const seller = await person(true);

    const res = await send('get', `/sellers/${seller.organisation!.id}`, null);

    expect(res.status).toBe(200);
    expect(res.body.data.seller.openListingsCount).toBe(0);
  });

  it('gives the same 404 for a made-up id and for a business that is switched off', async () => {
    const off = await person(true, { isActive: false });
    const missing = await send('get', `/sellers/${NO_ID}`, null);

    const hidden = await send('get', `/sellers/${off.organisation!.id}`, null);
    const hiddenForOwner = await send('get', `/sellers/${off.organisation!.id}`, off.auth);

    expect(missing.status).toBe(404);
    expect(hidden.status).toBe(404);
    expect(hidden.body).toEqual(missing.body);
    expect(hiddenForOwner.status).toBe(404);
  });

  it('comes back when the business is switched on again', async () => {
    const seller = await person(true, { isActive: false });
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: true },
    });

    expect((await send('get', `/sellers/${seller.organisation!.id}`, null)).status).toBe(200);
  });

  it('gives 400 for an id that is not a UUID and 401 for a wrong token', async () => {
    const seller = await person(true);

    const bad = await send('get', '/sellers/not-an-id', null);
    const token = await send('get', `/sellers/${seller.organisation!.id}`, 'Bearer nope');

    expect(bad.status).toBe(400);
    expect(details(bad)[0]).toMatchObject({ field: 'id' });
    expect(token.status).toBe(401);
  });

  it('is only a read: nothing else under /sellers exists', async () => {
    const seller = await person(true);

    expect((await send('post', '/sellers', seller.auth, {})).status).toBe(404);
    expect((await send('put', `/sellers/${seller.organisation!.id}`, seller.auth, {})).status).toBe(
      404,
    );
  });
});

describe('GET /listings?sellerId= (Step 2.2)', () => {
  it('shows only the open listings of that business, newest first', async () => {
    const { commodity } = await makeMilk();
    const a = await person(true);
    const b = await person(true);
    const first = await listing(a.organisation!.id, commodity.id, 'ACTIVE', 1);
    const second = await listing(a.organisation!.id, commodity.id, 'ACTIVE', 2);
    await listing(a.organisation!.id, commodity.id, 'DRAFT');
    await listing(a.organisation!.id, commodity.id, 'CANCELLED');
    await listing(b.organisation!.id, commodity.id, 'ACTIVE', 3);

    const res = await send('get', `/listings?sellerId=${a.organisation!.id}`, null);

    expect(res.status).toBe(200);
    expect(ids(res)).toEqual([second.id, first.id]);
    expect(res.body.meta.total).toBe(2);
    expect(
      res.body.data.every((l: { seller: { id: string } }) => l.seller.id === a.organisation!.id),
    ).toBe(true);
  });

  it('works together with the other filters', async () => {
    const { commodity } = await makeMilk();
    const { commodity: wheat } = await makeWheat();
    const a = await person(true);
    const milk = await listing(a.organisation!.id, commodity.id);
    await listing(a.organisation!.id, wheat.id);

    const res = await send(
      'get',
      `/listings?sellerId=${a.organisation!.id}&commodityId=${commodity.id}`,
      null,
    );

    expect(ids(res)).toEqual([milk.id]);
  });

  it('gives an empty list for a business with nothing, a made-up id, or a switched-off business', async () => {
    const { commodity } = await makeMilk();
    const empty = await person(true);
    const off = await person(true, { isActive: false });
    await listing(off.organisation!.id, commodity.id);

    for (const id of [empty.organisation!.id, NO_ID, off.organisation!.id]) {
      const res = await send('get', `/listings?sellerId=${id}`, null);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    }
  });

  it('gives 400 when sellerId is not a UUID', async () => {
    const res = await send('get', '/listings?sellerId=abc', null);

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'sellerId', code: 'INVALID' });
  });
});

describe('Swagger for the seller', () => {
  it('documents GET /sellers/{id} as public with the error answers', () => {
    const doc = buildOpenApiDocument();
    const op = doc.paths['/api/v1/sellers/{id}']?.get;

    expect(op?.tags).toContain('Sellers');
    expect(op?.security).toEqual([{}, { bearerAuth: [] }]);
    expect(Object.keys(op?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '404', '429', '500']),
    );
    const params = (doc.paths['/api/v1/listings']?.get?.parameters ?? []) as { name: string }[];
    expect(params.map((p) => p.name)).toContain('sellerId');
  });
});
