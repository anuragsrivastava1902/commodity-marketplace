import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing } from '../../../tests/helpers/factories';
import { makeMilk, NO_ID, person, send } from '../../../tests/helpers/listings';

type Status = 'DRAFT' | 'ACTIVE' | 'CANCELLED';

async function listingOf(
  owner: Awaited<ReturnType<typeof person>>,
  commodityId: string,
  status: Status = 'ACTIVE',
) {
  return createTestListing({
    organisationId: owner.organisation!.id,
    commodityId,
    status,
    publishedAt: status === 'DRAFT' ? null : new Date(),
  });
}

describe('GET /listings/:id (public when open for sale)', () => {
  it('lets a visitor read an Active listing, with no phone and isMine false', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(true, { phone: '9123456780', name: 'Shree Ram Dairy' });
    const listing = await listingOf(seller, commodity.id);

    const res = await send('get', `/listings/${listing.id}`, null);

    expect(res.status).toBe(200);
    expect(res.body.data.listing).toMatchObject({
      id: listing.id,
      status: 'ACTIVE',
      isMine: false,
      seller: { name: 'Shree Ram Dairy', phone: null },
    });
    expect(JSON.stringify(res.body)).not.toContain('9123456780');
  });

  it('gives the phone to a logged-in person who is not the owner (with or without a business)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person(true, { phone: '9123456780' });
    const listing = await listingOf(seller, commodity.id);
    const withBusiness = await person();
    const withoutBusiness = await person(false);

    for (const viewer of [withBusiness, withoutBusiness]) {
      const res = await send('get', `/listings/${listing.id}`, viewer.auth);
      expect(res.status).toBe(200);
      expect(res.body.data.listing.seller.phone).toBe('9123456780');
      expect(res.body.data.listing.isMine).toBe(false);
    }
  });

  it('lets the owner read their own listing in every status, with isMine true', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    for (const status of ['DRAFT', 'ACTIVE', 'CANCELLED'] as const) {
      const listing = await listingOf(seller, commodity.id, status);

      const res = await send('get', `/listings/${listing.id}`, seller.auth);

      expect(res.status, status).toBe(200);
      expect(res.body.data.listing).toMatchObject({ status, isMine: true });
    }
  });

  it('lets the owner read a listing even when their business or the commodity is switched off', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await listingOf(seller, commodity.id);
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });

    expect((await send('get', `/listings/${listing.id}`, seller.auth)).status).toBe(200);
  });

  it('answers a visitor and another business with the SAME 404 as for a made-up id, for every hidden case', async () => {
    const { commodity } = await makeMilk();
    const owner = await person();
    const other = await person();
    const madeUp = await send('get', `/listings/${NO_ID}`, null);

    const draft = await listingOf(owner, commodity.id, 'DRAFT');
    const cancelled = await listingOf(owner, commodity.id, 'CANCELLED');
    const businessOff = await listingOf(await person(), commodity.id);
    await prisma.organisation.update({
      where: { id: businessOff.organisationId },
      data: { isActive: false },
    });
    const otherCommodity = (await makeMilkLike()).commodity;
    const commodityOff = await listingOf(owner, otherCommodity.id);
    await prisma.commodity.update({ where: { id: otherCommodity.id }, data: { isActive: false } });
    const sold = await createTestListing({
      organisationId: owner.organisation!.id,
      commodityId: commodity.id,
      status: 'SOLD',
    });

    for (const [name, listing] of Object.entries({
      draft,
      cancelled,
      businessOff,
      commodityOff,
      sold,
    })) {
      for (const viewer of [null, other.auth]) {
        const res = await send('get', `/listings/${listing.id}`, viewer);
        expect(res.status, name).toBe(404);
        expect(res.body, name).toEqual(madeUp.body);
      }
    }
  });

  it('gives 404 for a made-up id and 400 for a bad id', async () => {
    expect((await send('get', `/listings/${NO_ID}`, null)).status).toBe(404);
    expect((await send('get', '/listings/not-an-id', null)).status).toBe(400);
  });

  it('gives 401 for a wrong token and for the token of a disabled user', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await listingOf(seller, commodity.id);
    const buyer = await person(false);
    await prisma.user.update({ where: { id: buyer.user.id }, data: { isActive: false } });

    expect((await send('get', `/listings/${listing.id}`, 'Bearer abc.def.ghi')).status).toBe(401);
    expect((await send('get', `/listings/${listing.id}`, buyer.auth)).status).toBe(401);
  });

  it('gives 404 on the next read after the seller cancels (a page that was open before)', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const listing = await listingOf(seller, commodity.id);

    expect((await send('get', `/listings/${listing.id}`, null)).status).toBe(200);
    const cancel = await send('post', `/listings/${listing.id}/cancel`, seller.auth, {});
    expect(cancel.status).toBe(200);

    expect((await send('get', `/listings/${listing.id}`, null)).status).toBe(404);
    // And the owner still sees it.
    expect(
      (await send('get', `/listings/${listing.id}`, seller.auth)).body.data.listing.status,
    ).toBe('CANCELLED');
  });

  it('shows a published Draft to a visitor only after it is published', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const draft = await listingOf(seller, commodity.id, 'DRAFT');
    await prisma.listingAttribute.deleteMany({ where: { listingId: draft.id } });
    await prisma.listing.update({
      where: { id: draft.id },
      data: { description: 'x' },
    });
    const before = await send('get', `/listings/${draft.id}`, null);
    await prisma.listing.update({
      where: { id: draft.id },
      data: { status: 'ACTIVE', publishedAt: new Date() },
    });
    const after = await send('get', `/listings/${draft.id}`, null);

    expect(before.status).toBe(404);
    expect(after.status).toBe(200);
  });

  it('keeps the history private: a visitor gets 401, another business 404, the owner 200', async () => {
    const { commodity } = await makeMilk();
    const seller = await person();
    const other = await person();
    const listing = await listingOf(seller, commodity.id);

    expect((await send('get', `/listings/${listing.id}/history`, null)).status).toBe(401);
    expect((await send('get', `/listings/${listing.id}/history`, other.auth)).status).toBe(404);
    expect((await send('get', `/listings/${listing.id}/history`, seller.auth)).status).toBe(200);
  });

  it('does not read the word "mine" as an id (the route order is kept)', async () => {
    const buyer = await person(false);

    const res = await send('get', '/listings/mine', buyer.auth);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });
});

// A second commodity (milk-like, different code), so one test can switch it off alone.
async function makeMilkLike() {
  const { createTestCommodity, createTestUnit } = await import('../../../tests/helpers/factories');
  const unit = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
  const commodity = await createTestCommodity({ code: 'GHEE', name: 'Ghee', unitId: unit.id });
  return { commodity };
}
