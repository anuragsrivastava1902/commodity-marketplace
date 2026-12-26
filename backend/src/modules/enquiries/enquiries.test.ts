import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing, createTestRequirement } from '../../../tests/helpers/factories';
import { NO_ID, makeMilk, person, send } from '../../../tests/helpers/listings';
import { buildOpenApiDocument } from '../../docs/openapi';
import { enquiriesListResponseSchema } from './enquiries.schema';

async function setup() {
  const { commodity } = await makeMilk();
  const seller = await person(true, { name: 'Shree Dairy', businessType: 'DAIRY' });
  const buyer = await person(true, { name: 'City Sweets', businessType: 'TRADER' });
  const listing = await createTestListing({
    organisationId: seller.organisation!.id,
    commodityId: commodity.id,
    quantityTotal: 100,
    quantityAvailable: 80,
    pricePerUnit: 52.5,
    status: 'ACTIVE',
    publishedAt: new Date(),
  });
  const requirement = await createTestRequirement({
    organisationId: buyer.organisation!.id,
    commodityId: commodity.id,
    quantity: 200,
    expectedPricePerUnit: 48,
  });
  return { commodity, seller, buyer, listing, requirement };
}

const post = (auth: string | null, body: unknown) => send('post', '/enquiries', auth, body);
const supply = (id: string, extra: object = {}) => ({
  sourceType: 'SUPPLY',
  sourceId: id,
  quantity: 20,
  ...extra,
});
const demand = (id: string, extra: object = {}) => ({
  sourceType: 'REQUIREMENT',
  sourceId: id,
  quantity: 30,
  ...extra,
});
const inbox = (auth: string | null, box: string, query = '') =>
  send('get', `/enquiries?box=${box}${query}`, auth);
const codes = (res: { body: { error: { details: Array<{ code?: string }> } } }) =>
  res.body.error.details.map((d) => d.code);

describe('POST /enquiries: a buyer enquires on a supply listing', () => {
  it('saves it as Pending, with the snapshot, the sender business and no change to the stock', async () => {
    const { seller, buyer, listing } = await setup();

    const res = await post(buyer.auth, supply(listing.id, { message: '  Can you deliver?  ' }));

    expect(res.status).toBe(201);
    const e = res.body.data.enquiry;
    expect(e).toMatchObject({
      sourceType: 'SUPPLY',
      listingId: listing.id,
      requirementId: null,
      status: 'PENDING',
      quantity: 20,
      message: 'Can you deliver?',
      response: null,
      myRole: 'SENDER',
      sourceOpen: true,
    });
    expect(e.snapshot).toMatchObject({
      commodity: { name: 'Milk', code: 'MILK' },
      pricePerUnit: 52.5,
    });
    expect(e.snapshot.place.map((p: { type: string }) => p.type)).toEqual([
      'STATE',
      'DISTRICT',
      'BLOCK',
      'VILLAGE',
    ]);
    // The business of the sender and of the receiver, and the phone of both.
    expect(e.sender).toEqual({
      businessName: 'City Sweets',
      personName: buyer.user.name,
      phone: buyer.organisation!.phone,
    });
    expect(e.receiver).toEqual({
      businessName: 'Shree Dairy',
      personName: null,
      phone: seller.organisation!.phone,
    });
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    expect(row.senderUserId).toBe(buyer.user.id);
    expect(row.senderOrganisationId).toBe(buyer.organisation!.id);
    expect(row.receiverOrganisationId).toBe(seller.organisation!.id);
    // Nothing is reserved or changed.
    const after = await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } });
    expect(after.quantityAvailable.toNumber()).toBe(80);
    expect(after.status).toBe('ACTIVE');
  });

  it('works for a person with no business (the person name and login phone are used)', async () => {
    const { listing } = await setup();
    const me = await person(false);

    const res = await post(me.auth, supply(listing.id));

    expect(res.status).toBe(201);
    expect(res.body.data.enquiry.sender).toEqual({
      businessName: null,
      personName: me.user.name,
      phone: me.user.phone,
    });
    const row = await prisma.enquiry.findFirstOrThrow();
    expect(row.senderOrganisationId).toBeNull();
  });

  it('takes the sender from the login, not from the body', async () => {
    const { listing } = await setup();
    const me = await person(false);
    const other = await person(false);

    const res = await post(
      me.auth,
      supply(listing.id, { senderUserId: other.user.id, status: 'CLOSED' }),
    );

    expect(res.status).toBe(201);
    const row = await prisma.enquiry.findFirstOrThrow();
    expect(row.senderUserId).toBe(me.user.id);
    expect(row.status).toBe('PENDING');
  });

  it('accepts the whole available quantity, and refuses more (400 MORE_THAN_AVAILABLE)', async () => {
    const { listing } = await setup();
    const me = await person(false);

    expect((await post(me.auth, supply(listing.id, { quantity: 80 }))).status).toBe(201);
    const other = await person(false);
    const res = await post(other.auth, supply(listing.id, { quantity: 80.001 }));

    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({
      field: 'quantity',
      code: 'MORE_THAN_AVAILABLE',
    });
  });

  it('works on a partly sold listing', async () => {
    const { listing } = await setup();
    await prisma.listing.update({
      where: { id: listing.id },
      data: { status: 'PARTIALLY_FULFILLED' },
    });
    const me = await person(false);

    expect((await post(me.auth, supply(listing.id))).status).toBe(201);
  });
});

describe('POST /enquiries: a seller enquires on a buyer requirement (same module)', () => {
  it('saves it with the requirement as the source', async () => {
    const { seller, buyer, requirement } = await setup();

    const res = await post(seller.auth, demand(requirement.id, { quantity: 500 }));

    expect(res.status).toBe(201);
    const e = res.body.data.enquiry;
    expect(e).toMatchObject({
      sourceType: 'REQUIREMENT',
      listingId: null,
      requirementId: requirement.id,
      quantity: 500,
      status: 'PENDING',
    });
    expect(e.snapshot.pricePerUnit).toBe(48);
    expect(e.sender.businessName).toBe('Shree Dairy');
    expect(e.receiver.businessName).toBe('City Sweets');
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: e.id } });
    expect(row.receiverOrganisationId).toBe(buyer.organisation!.id);
  });

  it('allows a quantity above what the requirement asks (the seller says what they can supply)', async () => {
    const { seller, requirement } = await setup();

    expect((await post(seller.auth, demand(requirement.id, { quantity: 5000 }))).status).toBe(201);
  });

  it('keeps an empty expected price as null in the snapshot', async () => {
    const { seller, buyer, commodity } = await setup();
    const free = await createTestRequirement({
      organisationId: buyer.organisation!.id,
      commodityId: commodity.id,
      expectedPricePerUnit: null,
    });

    const res = await post(seller.auth, demand(free.id));

    expect(res.body.data.enquiry.snapshot.pricePerUnit).toBeNull();
  });
});

describe('POST /enquiries: checks', () => {
  it('gives 401 without a login and saves nothing', async () => {
    const { listing } = await setup();

    expect((await post(null, supply(listing.id))).status).toBe(401);
    expect(await prisma.enquiry.count()).toBe(0);
  });

  it('gives 401 to a disabled person', async () => {
    const { listing } = await setup();
    const me = await person(false);
    await prisma.user.update({ where: { id: me.user.id }, data: { isActive: false } });

    expect((await post(me.auth, supply(listing.id))).status).toBe(401);
  });

  it.each([
    ['a quantity of 0', { quantity: 0 }, 'TOO_LOW'],
    ['a negative quantity', { quantity: -4 }, 'TOO_LOW'],
    ['4 decimals', { quantity: 1.2345 }, 'TOO_MANY_DECIMALS'],
    ['a quantity as text', { quantity: 'ten' }, 'INVALID'],
    ['a message of 501 letters', { message: 'a'.repeat(501) }, 'TOO_LONG'],
  ])('gives 400 for %s', async (_name, change, code) => {
    const { listing } = await setup();
    const me = await person(false);
    const body: Record<string, unknown> = { ...supply(listing.id), ...change };

    const res = await post(me.auth, body);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.error.details)).toContain(code);
    expect(await prisma.enquiry.count()).toBe(0);
  });

  it('gives 400 for a missing or wrong source type, and a bad id', async () => {
    const { listing } = await setup();
    const me = await person(false);

    expect((await post(me.auth, { sourceId: listing.id, quantity: 1 })).status).toBe(400);
    expect((await post(me.auth, { ...supply(listing.id), sourceType: 'ORDER' })).status).toBe(400);
    expect((await post(me.auth, { ...supply('abc') })).status).toBe(400);
  });

  it('accepts a message of exactly 500 letters, and an empty message is saved as nothing', async () => {
    const { listing } = await setup();
    const a = await person(false);
    const b = await person(false);

    expect((await post(a.auth, supply(listing.id, { message: 'a'.repeat(500) }))).status).toBe(201);
    const res = await post(b.auth, supply(listing.id, { message: '   ' }));
    expect(res.status).toBe(201);
    expect(res.body.data.enquiry.message).toBeNull();
  });

  it('refuses an enquiry on my own listing and on my own requirement (409 OWN_SOURCE)', async () => {
    const { seller, buyer, listing, requirement } = await setup();

    const a = await post(seller.auth, supply(listing.id));
    const b = await post(buyer.auth, demand(requirement.id));

    expect(a.status).toBe(409);
    expect(codes(a)).toContain('OWN_SOURCE');
    expect(b.status).toBe(409);
    expect(codes(b)).toContain('OWN_SOURCE');
    expect(await prisma.enquiry.count()).toBe(0);
  });

  it('gives 404 for a made-up id and for a draft listing', async () => {
    const { seller, commodity } = await setup();
    const me = await person(false);
    const draft = await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'DRAFT',
    });

    expect((await post(me.auth, supply(NO_ID))).status).toBe(404);
    expect((await post(me.auth, demand(NO_ID))).status).toBe(404);
    expect((await post(me.auth, supply(draft.id))).status).toBe(404);
  });

  it.each(['SOLD', 'EXPIRED', 'CANCELLED'] as const)(
    'gives 409 SOURCE_NOT_OPEN for a listing that is %s',
    async (status) => {
      const { listing } = await setup();
      const me = await person(false);
      await prisma.listing.update({ where: { id: listing.id }, data: { status } });

      const res = await post(me.auth, supply(listing.id));

      expect(res.status).toBe(409);
      expect(codes(res)).toContain('SOURCE_NOT_OPEN');
    },
  );

  it('gives 409 SOURCE_NOT_OPEN for a listing whose last day has passed', async () => {
    const { listing } = await setup();
    const me = await person(false);
    await prisma.listing.update({
      where: { id: listing.id },
      data: { availableUntil: new Date('2020-01-01T00:00:00.000Z') },
    });

    expect(codes(await post(me.auth, supply(listing.id)))).toContain('SOURCE_NOT_OPEN');
  });

  it.each(['PAUSED', 'CLOSED', 'EXPIRED'] as const)(
    'gives 409 SOURCE_NOT_OPEN for a requirement that is %s',
    async (status) => {
      const { seller, requirement } = await setup();
      await prisma.buyRequirement.update({ where: { id: requirement.id }, data: { status } });

      const res = await post(seller.auth, demand(requirement.id));

      expect(res.status).toBe(409);
      expect(codes(res)).toContain('SOURCE_NOT_OPEN');
    },
  );

  it('gives 409 SOURCE_NOT_OPEN when the business is switched off', async () => {
    const { seller, listing } = await setup();
    const me = await person(false);
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { isActive: false },
    });

    expect(codes(await post(me.auth, supply(listing.id)))).toContain('SOURCE_NOT_OPEN');
  });
});

describe('POST /enquiries: the quantity is optional', () => {
  it('lets a buyer just ask about a supply listing, with no quantity', async () => {
    const { listing } = await setup();
    const me = await person(false);

    const res = await post(me.auth, { sourceType: 'SUPPLY', sourceId: listing.id });

    expect(res.status).toBe(201);
    expect(res.body.data.enquiry.quantity).toBeNull();
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id: res.body.data.enquiry.id } });
    expect(row.quantity).toBeNull();
    // The stock is not touched, as always.
    expect(
      (
        await prisma.listing.findUniqueOrThrow({ where: { id: listing.id } })
      ).quantityAvailable.toNumber(),
    ).toBe(80);
  });

  it('lets a seller offer on a requirement with no quantity', async () => {
    const { seller, requirement } = await setup();

    const res = await post(seller.auth, { sourceType: 'REQUIREMENT', sourceId: requirement.id });

    expect(res.status).toBe(201);
    expect(res.body.data.enquiry.quantity).toBeNull();
  });

  it('still refuses a quantity that is given and wrong: 0, negative, text, null, too many decimals, more than available', async () => {
    const { listing } = await setup();
    const me = await person(false);

    for (const quantity of [0, -1, 'ten', null, 1.2345]) {
      const res = await post(me.auth, { sourceType: 'SUPPLY', sourceId: listing.id, quantity });
      expect(res.status, JSON.stringify(quantity)).toBe(400);
    }
    const tooMuch = await post(me.auth, supply(listing.id, { quantity: 81 }));
    expect(tooMuch.status).toBe(400);
    expect(await prisma.enquiry.count()).toBe(0);
  });

  it('shows an enquiry with no quantity in the lists and in one enquiry', async () => {
    const { seller, listing } = await setup();
    const me = await person(false);
    const made = await post(me.auth, { sourceType: 'SUPPLY', sourceId: listing.id });

    const list = await inbox(seller.auth, 'received');
    const one = await send('get', `/enquiries/${made.body.data.enquiry.id}`, seller.auth);

    expect(list.body.data[0].quantity).toBeNull();
    expect(one.body.data.enquiry.quantity).toBeNull();
  });
});

describe('POST /enquiries: duplicates', () => {
  it('refuses a second Pending enquiry from the same person on the same source, with the old id', async () => {
    const { listing } = await setup();
    const me = await person(false);
    const first = await post(me.auth, supply(listing.id));

    const second = await post(me.auth, supply(listing.id, { quantity: 5 }));

    expect(second.status).toBe(409);
    expect(second.body.error.details).toContainEqual({
      field: 'enquiry',
      code: 'ENQUIRY_ALREADY_PENDING',
      enquiryId: first.body.data.enquiry.id,
    });
    expect(await prisma.enquiry.count()).toBe(1);
  });

  it('makes only one enquiry when three requests come at the same moment', async () => {
    const { listing } = await setup();
    const me = await person(false);

    const results = await Promise.all([
      post(me.auth, supply(listing.id)),
      post(me.auth, supply(listing.id)),
      post(me.auth, supply(listing.id)),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.enquiry.count()).toBe(1);
  });

  it('lets two different people enquire on the same listing, and one person on two listings', async () => {
    const { seller, commodity, listing } = await setup();
    const other = await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });
    const a = await person(false);
    const b = await person(false);

    expect((await post(a.auth, supply(listing.id))).status).toBe(201);
    expect((await post(b.auth, supply(listing.id))).status).toBe(201);
    expect((await post(a.auth, supply(other.id))).status).toBe(201);
  });

  it('allows a new enquiry after the old one is Responded or Closed', async () => {
    const { seller, listing } = await setup();
    const me = await person(false);
    const first = await post(me.auth, supply(listing.id));
    await send('post', `/enquiries/${first.body.data.enquiry.id}/respond`, seller.auth, {
      response: 'Yes',
    });

    const second = await post(me.auth, supply(listing.id));
    expect(second.status).toBe(201);

    await send('post', `/enquiries/${second.body.data.enquiry.id}/close`, me.auth);
    const third = await post(me.auth, supply(listing.id));
    expect(third.status).toBe(201);
    expect(await prisma.enquiry.count()).toBe(3);
  });
});

describe('GET /enquiries: the Sent and Received tabs', () => {
  it('shows each enquiry in the right tab, and only to the right people', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    const stranger = await person(true);
    const noBusiness = await person(false);
    await post(buyer.auth, supply(listing.id));
    await post(seller.auth, demand(requirement.id));
    await post(noBusiness.auth, supply(listing.id));

    const buyerSent = await inbox(buyer.auth, 'sent');
    const buyerGot = await inbox(buyer.auth, 'received');
    const sellerSent = await inbox(seller.auth, 'sent');
    const sellerGot = await inbox(seller.auth, 'received');

    expect(buyerSent.body.data).toHaveLength(1);
    expect(buyerSent.body.data[0]).toMatchObject({ sourceType: 'SUPPLY', myRole: 'SENDER' });
    expect(buyerGot.body.data).toHaveLength(1);
    expect(buyerGot.body.data[0]).toMatchObject({ sourceType: 'REQUIREMENT', myRole: 'RECEIVER' });
    expect(sellerSent.body.data).toHaveLength(1);
    expect(sellerSent.body.data[0].sourceType).toBe('REQUIREMENT');
    expect(sellerGot.body.data).toHaveLength(2);
    expect(sellerGot.body.data.every((e: { myRole: string }) => e.myRole === 'RECEIVER')).toBe(
      true,
    );
    // A third business sees nothing. A person with no business has only Sent.
    expect((await inbox(stranger.auth, 'sent')).body.data).toEqual([]);
    expect((await inbox(stranger.auth, 'received')).body.data).toEqual([]);
    expect((await inbox(noBusiness.auth, 'sent')).body.data).toHaveLength(1);
    const none = await inbox(noBusiness.auth, 'received');
    expect(none.status).toBe(200);
    expect(none.body.data).toEqual([]);
    expect(none.body.meta.total).toBe(0);
  });

  it('is newest first, in pages, and filters by status with a matching total', async () => {
    const { seller, commodity } = await setup();
    const me = await person(false);
    const listings = [];
    for (let i = 0; i < 3; i++) {
      listings.push(
        await createTestListing({
          organisationId: seller.organisation!.id,
          commodityId: commodity.id,
          status: 'ACTIVE',
          publishedAt: new Date(),
        }),
      );
    }
    const made = [];
    for (const l of listings) made.push((await post(me.auth, supply(l.id))).body.data.enquiry.id);
    await send('post', `/enquiries/${made[0]}/respond`, seller.auth, { response: 'ok' });

    const all = await inbox(me.auth, 'sent');
    const page2 = await inbox(me.auth, 'sent', '&pageSize=2&page=2');
    const pending = await inbox(me.auth, 'sent', '&status=PENDING');

    expect(all.body.data.map((e: { id: string }) => e.id)).toEqual([...made].reverse());
    expect(all.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 3 });
    expect(page2.body.data).toHaveLength(1);
    expect(pending.body.meta.total).toBe(2);
    expect(pending.body.data.every((e: { status: string }) => e.status === 'PENDING')).toBe(true);
    expect(enquiriesListResponseSchema.safeParse(all.body).success).toBe(true);
  });

  it('gives 401 without a login, and 400 for no box, a wrong box or a wrong status', async () => {
    const me = await person(false);

    expect((await send('get', '/enquiries?box=sent', null)).status).toBe(401);
    expect((await send('get', '/enquiries', me.auth)).status).toBe(400);
    expect((await inbox(me.auth, 'all')).status).toBe(400);
    expect((await inbox(me.auth, 'sent', '&status=OPEN')).status).toBe(400);
  });
});

describe('GET /enquiries/:id', () => {
  it('lets the sender and the receiver read it, and nobody else (404)', async () => {
    const { seller, buyer, listing } = await setup();
    const stranger = await person(true);
    const noBusiness = await person(false);
    const made = await post(buyer.auth, supply(listing.id));
    const id = made.body.data.enquiry.id;

    const bySender = await send('get', `/enquiries/${id}`, buyer.auth);
    const byReceiver = await send('get', `/enquiries/${id}`, seller.auth);

    expect(bySender.body.data.enquiry.myRole).toBe('SENDER');
    expect(byReceiver.body.data.enquiry.myRole).toBe('RECEIVER');
    for (const who of [stranger, noBusiness]) {
      const res = await send('get', `/enquiries/${id}`, who.auth);
      expect(res.status).toBe(404);
      expect(JSON.stringify(res.body)).not.toContain(buyer.organisation!.phone);
    }
    expect((await send('get', `/enquiries/${NO_ID}`, buyer.auth)).status).toBe(404);
    expect((await send('get', `/enquiries/${id}`, null)).status).toBe(401);
    expect((await send('get', '/enquiries/abc', buyer.auth)).status).toBe(400);
  });

  it('does not let the sender read another business through the receiver side', async () => {
    // The sender has a business too. Their business is not the receiver, so they are only the SENDER.
    const { buyer, listing } = await setup();
    const made = await post(buyer.auth, supply(listing.id));

    const res = await send('get', `/enquiries/${made.body.data.enquiry.id}`, buyer.auth);

    expect(res.body.data.enquiry.myRole).toBe('SENDER');
  });
});

describe('reply and close', () => {
  async function made() {
    const k = await setup();
    const buyerPerson = await person(false);
    const res = await post(buyerPerson.auth, supply(k.listing.id));
    return { ...k, asker: buyerPerson, id: res.body.data.enquiry.id as string };
  }
  const respond = (auth: string | null, id: string, response: unknown) =>
    send('post', `/enquiries/${id}/respond`, auth, { response });
  const close = (auth: string | null, id: string) => send('post', `/enquiries/${id}/close`, auth);

  it('lets the receiver reply once: Responded, the sender sees it', async () => {
    const { seller, asker, id } = await made();

    const res = await respond(seller.auth, id, '  Yes, Monday  ');

    expect(res.status).toBe(200);
    expect(res.body.data.enquiry).toMatchObject({ status: 'RESPONDED', response: 'Yes, Monday' });
    expect(res.body.data.enquiry.respondedAt).toEqual(expect.any(String));
    const seen = await send('get', `/enquiries/${id}`, asker.auth);
    expect(seen.body.data.enquiry).toMatchObject({ status: 'RESPONDED', response: 'Yes, Monday' });
    // The pending key is freed.
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id } })).pendingKey).toBeNull();
  });

  it('refuses a second reply (409 ALREADY_RESPONDED) and a reply to a closed enquiry (409 ENQUIRY_CLOSED)', async () => {
    const { seller, asker, id } = await made();
    await respond(seller.auth, id, 'one');

    const again = await respond(seller.auth, id, 'two');
    expect(again.status).toBe(409);
    expect(codes(again)).toContain('ALREADY_RESPONDED');

    await close(asker.auth, id);
    const late = await respond(seller.auth, id, 'three');
    expect(late.status).toBe(409);
    expect(codes(late)).toContain('ENQUIRY_CLOSED');
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id } })).response).toBe('one');
  });

  it('only one of two replies at the same moment wins', async () => {
    const { seller, id } = await made();

    const results = await Promise.all([
      respond(seller.auth, id, 'a'),
      respond(seller.auth, id, 'b'),
      respond(seller.auth, id, 'c'),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });

  it('does not let the sender or another business reply (404), and the enquiry stays Pending', async () => {
    const { buyer, asker, id } = await made();

    expect((await respond(asker.auth, id, 'I answer myself')).status).toBe(404);
    expect((await respond(buyer.auth, id, 'Not mine')).status).toBe(404);
    expect((await respond(null, id, 'x')).status).toBe(401);
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
  });

  it.each([
    ['an empty reply', '   ', 'REQUIRED'],
    ['a reply of 501 letters', 'a'.repeat(501), 'TOO_LONG'],
  ])('gives 400 for %s', async (_name, text, code) => {
    const { seller, id } = await made();

    const res = await respond(seller.auth, id, text);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.error.details)).toContain(code);
  });

  it('lets both the sender and the receiver close, also after a reply, and never twice', async () => {
    const { seller, asker, id } = await made();

    const bySender = await close(asker.auth, id);
    expect(bySender.status).toBe(200);
    expect(bySender.body.data.enquiry.status).toBe('CLOSED');
    expect(bySender.body.data.enquiry.closedAt).toEqual(expect.any(String));
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id } });
    expect(row.closedByUserId).toBe(asker.user.id);
    expect(row.pendingKey).toBeNull();

    const twice = await close(seller.auth, id);
    expect(twice.status).toBe(409);
    expect(codes(twice)).toContain('ALREADY_CLOSED');
  });

  it('lets the receiver close a Responded enquiry', async () => {
    const { seller, id } = await made();
    await respond(seller.auth, id, 'ok');

    const res = await close(seller.auth, id);

    expect(res.status).toBe(200);
    expect(res.body.data.enquiry.status).toBe('CLOSED');
  });

  it('does not let a third person close it (404)', async () => {
    const { buyer, id } = await made();
    const nobody = await person(false);

    expect((await close(buyer.auth, id)).status).toBe(404);
    expect((await close(nobody.auth, id)).status).toBe(404);
    expect((await close(null, id)).status).toBe(401);
    expect((await close(buyer.auth, NO_ID)).status).toBe(404);
  });
});

describe('the history stays', () => {
  it('stays readable and unchanged after the listing is edited, sold and expired', async () => {
    const { seller, listing, commodity } = await setup();
    const me = await person(false);
    const made = await post(me.auth, supply(listing.id));
    const id = made.body.data.enquiry.id;
    const before = (await send('get', `/enquiries/${id}`, me.auth)).body.data.enquiry;

    await prisma.listing.update({
      where: { id: listing.id },
      data: { pricePerUnit: 99, status: 'SOLD', quantityAvailable: 0 },
    });
    await prisma.commodity.update({ where: { id: commodity.id }, data: { name: 'Renamed' } });
    await prisma.organisation.update({
      where: { id: seller.organisation!.id },
      data: { name: 'New Name Dairy' },
    });

    const mine = await send('get', `/enquiries/${id}`, me.auth);
    const theirs = await send('get', `/enquiries/${id}`, seller.auth);

    for (const res of [mine, theirs]) {
      expect(res.status).toBe(200);
      expect(res.body.data.enquiry.sourceOpen).toBe(false);
      expect(res.body.data.enquiry.snapshot).toEqual(before.snapshot);
      expect(res.body.data.enquiry.receiver.businessName).toBe('Shree Dairy');
      expect(res.body.data.enquiry.quantity).toBe(20);
    }
    // It is still in the lists, and the receiver can still reply.
    expect((await inbox(me.auth, 'sent')).body.data).toHaveLength(1);
    expect((await inbox(seller.auth, 'received')).body.data).toHaveLength(1);
    const reply = await send('post', `/enquiries/${id}/respond`, seller.auth, {
      response: 'Sorry',
    });
    expect(reply.status).toBe(200);
  });

  it('stays readable after a requirement expires or is closed', async () => {
    const { seller, buyer, requirement } = await setup();
    const made = await post(seller.auth, demand(requirement.id));
    const id = made.body.data.enquiry.id;
    await prisma.buyRequirement.update({
      where: { id: requirement.id },
      data: { status: 'EXPIRED' },
    });

    const res = await send('get', `/enquiries/${id}`, buyer.auth);

    expect(res.status).toBe(200);
    expect(res.body.data.enquiry.sourceOpen).toBe(false);
    expect(res.body.data.enquiry.snapshot.commodity.name).toBe('Milk');
  });

  it('shows sourceOpen true while the source is open, and the answer holds no price, order or stock fields', async () => {
    const { listing } = await setup();
    const me = await person(false);
    const made = await post(me.auth, supply(listing.id));

    const e = made.body.data.enquiry;

    expect(e.sourceOpen).toBe(true);
    expect(Object.keys(e).sort()).toEqual(
      [
        'closedAt',
        'createdAt',
        'id',
        'listingId',
        'message',
        'myRole',
        'quantity',
        'receiver',
        'requirementId',
        'respondedAt',
        'response',
        'sender',
        'snapshot',
        'sourceOpen',
        'sourceType',
        'status',
        'updatedAt',
      ].sort(),
    );
  });
});

describe('the commodity code in the snapshot', () => {
  it('is saved for the icon, and is null for an old enquiry that has none', async () => {
    const { listing, seller } = await setup();
    const me = await person(false);
    const made = await post(me.auth, supply(listing.id));
    const id = made.body.data.enquiry.id;
    expect(made.body.data.enquiry.snapshot.commodity.code).toBe('MILK');

    // An enquiry saved before the code existed: remove it from the snapshot.
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id } });
    const snapshot = row.snapshot as { commodity: Record<string, unknown> };
    delete snapshot.commodity.code;
    await prisma.enquiry.update({ where: { id }, data: { snapshot: snapshot as object } });

    const res = await send('get', `/enquiries/${id}`, seller.auth);
    expect(res.body.data.enquiry.snapshot.commodity.code).toBeNull();
  });
});

describe('the documentation', () => {
  it('lists the enquiry endpoints with the "not an order" text', () => {
    const doc = buildOpenApiDocument();
    const paths = doc.paths ?? {};

    expect(paths['/api/v1/enquiries']).toHaveProperty('post');
    expect(paths['/api/v1/enquiries']).toHaveProperty('get');
    expect(paths['/api/v1/enquiries/attention']).toHaveProperty('get');
    expect(paths['/api/v1/enquiries/counts']).toBeUndefined();
    expect(paths['/api/v1/enquiries/{id}']).toHaveProperty('get');
    expect(paths['/api/v1/enquiries/{id}/respond']).toHaveProperty('post');
    expect(paths['/api/v1/enquiries/{id}/close']).toHaveProperty('post');
    expect(JSON.stringify(paths['/api/v1/enquiries'])).toContain('NOT an order');
  });
});
