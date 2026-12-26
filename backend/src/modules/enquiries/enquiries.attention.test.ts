import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestListing, createTestRequirement } from '../../../tests/helpers/factories';
import { makeMilk, person, send } from '../../../tests/helpers/listings';
import { attentionResponseSchema } from './enquiries.schema';

async function setup() {
  const { commodity } = await makeMilk();
  const seller = await person(true, { name: 'Shree Dairy' });
  const buyer = await person(true, { name: 'City Sweets' });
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

const attention = (auth: string | null) => send('get', '/enquiries/attention', auth);
const ask = (auth: string | null, sourceId: string, type = 'SUPPLY', quantity = 20) =>
  send('post', '/enquiries', auth, { sourceType: type, sourceId, quantity });
const respond = (auth: string | null, id: string) =>
  send('post', `/enquiries/${id}/respond`, auth, { response: 'Yes' });
const open = (auth: string | null, id: string) => send('get', `/enquiries/${id}`, auth);
const hoursAgo = (h: number) => new Date(Date.now() - h * 3600 * 1000);

describe('GET /enquiries/attention', () => {
  it('gives 401 to a visitor', async () => {
    expect((await attention(null)).status).toBe(401);
  });

  it('is empty when nothing needs me', async () => {
    const me = await person(true);

    const res = await attention(me.auth);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ total: 0, needsReply: 0, newReplies: 0, items: [] });
  });

  it('shows a Pending enquiry sent to my business as NEEDS_REPLY, with the sender business, and to nobody else', async () => {
    const { seller, buyer, listing } = await setup();
    const asker = await person(false);
    const stranger = await person(true);
    await ask(buyer.auth, listing.id);

    const mine = await attention(seller.auth);

    expect(mine.body.data).toMatchObject({ total: 1, needsReply: 1, newReplies: 0 });
    expect(mine.body.data.items).toHaveLength(1);
    expect(mine.body.data.items[0]).toMatchObject({
      reason: 'NEEDS_REPLY',
      sourceType: 'SUPPLY',
      quantity: 20,
      commodity: { name: 'Milk' },
      unit: { symbol: 'L' },
      otherName: 'City Sweets',
    });
    expect(attentionResponseSchema.safeParse(mine.body).success).toBe(true);
    // The sender, a third business and a person with no business have nothing waiting.
    for (const who of [buyer, stranger, asker]) {
      expect((await attention(who.auth)).body.data.total).toBe(0);
    }
  });

  it('says what the enquiry is about: SUPPLY (a buyer asked) or REQUIREMENT (a seller offers), for both reasons', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    // A seller offers on the buyer's requirement: the buyer must reply.
    const offerId = (await ask(seller.auth, requirement.id, 'REQUIREMENT', 23)).body.data.enquiry
      .id;
    // A buyer asks on the seller's listing: the seller must reply.
    const askId = (await ask(buyer.auth, listing.id)).body.data.enquiry.id;

    const forBuyer = (await attention(buyer.auth)).body.data.items;
    const forSeller = (await attention(seller.auth)).body.data.items;

    expect(forBuyer).toHaveLength(1);
    expect(forBuyer[0]).toMatchObject({
      id: offerId,
      reason: 'NEEDS_REPLY',
      sourceType: 'REQUIREMENT',
      quantity: 23,
      otherName: 'Shree Dairy',
    });
    expect(forSeller).toHaveLength(1);
    expect(forSeller[0]).toMatchObject({ id: askId, reason: 'NEEDS_REPLY', sourceType: 'SUPPLY' });

    // The replies come back with the same kind.
    await respond(buyer.auth, offerId);
    await respond(seller.auth, askId);
    const sellerBack = (await attention(seller.auth)).body.data.items;
    const buyerBack = (await attention(buyer.auth)).body.data.items;
    expect(sellerBack[0]).toMatchObject({
      id: offerId,
      reason: 'HAS_REPLY',
      sourceType: 'REQUIREMENT',
    });
    expect(buyerBack[0]).toMatchObject({ id: askId, reason: 'HAS_REPLY', sourceType: 'SUPPLY' });
  });

  it('gives quantity null for an enquiry that did not say how much', async () => {
    const { seller, listing } = await setup();
    const asker = await person(false);
    await send('post', '/enquiries', asker.auth, { sourceType: 'SUPPLY', sourceId: listing.id });

    const res = await attention(seller.auth);

    expect(res.body.data.items[0].quantity).toBeNull();
    expect(attentionResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('uses the person name when the sender has no business', async () => {
    const { seller, listing } = await setup();
    const asker = await person(false);
    await ask(asker.auth, listing.id);

    const res = await attention(seller.auth);

    expect(res.body.data.items[0].otherName).toBe(asker.user.name);
  });

  it('shows a reply to my enquiry as HAS_REPLY, with the receiver business, until I open it', async () => {
    const { seller, listing } = await setup();
    const asker = await person(false);
    const made = await ask(asker.auth, listing.id);
    const id = made.body.data.enquiry.id;
    // Before the reply nothing is shown to the sender.
    expect((await attention(asker.auth)).body.data.total).toBe(0);
    await respond(seller.auth, id);

    const before = await attention(asker.auth);
    expect(before.body.data).toMatchObject({ total: 1, needsReply: 0, newReplies: 1 });
    expect(before.body.data.items[0]).toMatchObject({
      id,
      reason: 'HAS_REPLY',
      otherName: 'Shree Dairy',
    });
    // The receiver has nothing waiting any more (the enquiry is answered).
    expect((await attention(seller.auth)).body.data.total).toBe(0);

    await open(asker.auth, id);
    expect((await attention(asker.auth)).body.data.total).toBe(0);
    const row = await prisma.enquiry.findUniqueOrThrow({ where: { id } });
    expect(row.senderSeenAt).toEqual(expect.any(Date));
  });

  it('does not clear the reply when the receiver or another person opens it, or when the list is read', async () => {
    const { seller, listing } = await setup();
    const asker = await person(false);
    const stranger = await person(true);
    const id = (await ask(asker.auth, listing.id)).body.data.enquiry.id;
    await respond(seller.auth, id);

    await open(seller.auth, id);
    await open(stranger.auth, id);
    await send('get', '/enquiries?box=sent', asker.auth);

    expect((await attention(asker.auth)).body.data.newReplies).toBe(1);
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id } })).senderSeenAt).toBeNull();
  });

  it('does not set the seen time when the sender opens an enquiry that has no reply yet, and keeps the first time', async () => {
    const { seller, listing } = await setup();
    const asker = await person(false);
    const id = (await ask(asker.auth, listing.id)).body.data.enquiry.id;

    await open(asker.auth, id);
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id } })).senderSeenAt).toBeNull();

    await respond(seller.auth, id);
    await open(asker.auth, id);
    const first = (await prisma.enquiry.findUniqueOrThrow({ where: { id } })).senderSeenAt;
    await open(asker.auth, id);
    const second = (await prisma.enquiry.findUniqueOrThrow({ where: { id } })).senderSeenAt;
    expect(first).not.toBeNull();
    expect(second).toEqual(first);
  });

  it('never shows a closed enquiry, a Pending one that was closed, or a reply that was closed', async () => {
    const { seller, listing, commodity } = await setup();
    const other = await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });
    const asker = await person(false);
    const a = (await ask(asker.auth, listing.id)).body.data.enquiry.id;
    const b = (await ask(asker.auth, other.id)).body.data.enquiry.id;
    await respond(seller.auth, b);

    await send('post', `/enquiries/${a}/close`, asker.auth);
    await send('post', `/enquiries/${b}/close`, seller.auth);

    expect((await attention(seller.auth)).body.data.total).toBe(0);
    expect((await attention(asker.auth)).body.data.total).toBe(0);
  });

  it('stops showing a reply after 14 days, but a Pending enquiry keeps waiting', async () => {
    const { seller, listing, commodity } = await setup();
    const other = await createTestListing({
      organisationId: seller.organisation!.id,
      commodityId: commodity.id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });
    const asker = await person(false);
    const waiting = (await ask(asker.auth, listing.id)).body.data.enquiry.id;
    const answered = (await ask(asker.auth, other.id)).body.data.enquiry.id;
    await respond(seller.auth, answered);
    // The reply is 15 days old, the Pending enquiry is 30 days old.
    await prisma.enquiry.update({
      where: { id: answered },
      data: { respondedAt: hoursAgo(15 * 24) },
    });
    await prisma.enquiry.update({ where: { id: waiting }, data: { createdAt: hoursAgo(30 * 24) } });

    expect((await attention(asker.auth)).body.data.total).toBe(0);
    const mine = await attention(seller.auth);
    expect(mine.body.data.needsReply).toBe(1);
    expect(mine.body.data.items[0].id).toBe(waiting);
    // A reply that is 13 days old is still shown.
    await prisma.enquiry.update({
      where: { id: answered },
      data: { respondedAt: hoursAgo(13 * 24) },
    });
    expect((await attention(asker.auth)).body.data.newReplies).toBe(1);
  });

  it('gives at most 3 rows, newest event first, and the right totals', async () => {
    const { seller, buyer, commodity, requirement } = await setup();
    const askers = [await person(false), await person(false), await person(false)];
    const listings = [];
    for (let i = 0; i < 5; i++) {
      listings.push(
        await createTestListing({
          organisationId: seller.organisation!.id,
          commodityId: commodity.id,
          status: 'ACTIVE',
          publishedAt: new Date(),
        }),
      );
    }
    // Five enquiries sent to the seller, at known times (hours ago: 5, 4, 3, 2, 1).
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) {
      const who = askers[i % 3];
      const id = (await ask(who.auth, listings[i].id)).body.data.enquiry.id;
      await prisma.enquiry.update({ where: { id }, data: { createdAt: hoursAgo(5 - i) } });
      ids.push(id);
    }
    // The seller has also sent an enquiry to the buyer requirement, and got a reply 30 min ago.
    const reqId = (await ask(seller.auth, requirement.id, 'REQUIREMENT', 7)).body.data.enquiry.id;
    await respond(buyer.auth, reqId);
    await prisma.enquiry.update({ where: { id: reqId }, data: { respondedAt: hoursAgo(0.5) } });

    const res = await attention(seller.auth);

    expect(res.body.data).toMatchObject({ total: 6, needsReply: 5, newReplies: 1 });
    expect(res.body.data.items).toHaveLength(3);
    expect(res.body.data.items.map((i: { id: string }) => i.id)).toEqual([reqId, ids[4], ids[3]]);
    expect(res.body.data.items[0].reason).toBe('HAS_REPLY');
  });

  it('does not put a phone number or a message in the answer', async () => {
    const { seller, buyer, listing } = await setup();
    await send('post', '/enquiries', buyer.auth, {
      sourceType: 'SUPPLY',
      sourceId: listing.id,
      quantity: 5,
      message: 'secret words here',
    });

    const text = JSON.stringify((await attention(seller.auth)).body);

    expect(text).not.toContain(buyer.organisation!.phone);
    expect(text).not.toContain(buyer.user.phone);
    expect(text).not.toContain('secret words here');
    expect(Object.keys(JSON.parse(text).data.items[0]).sort()).toEqual(
      ['at', 'commodity', 'id', 'otherName', 'quantity', 'reason', 'sourceType', 'unit'].sort(),
    );
  });

  it('shows an enquiry again after the history of its source changes (the snapshot is used)', async () => {
    const { seller, buyer, listing, commodity } = await setup();
    await ask(buyer.auth, listing.id);
    await prisma.commodity.update({ where: { id: commodity.id }, data: { name: 'Renamed' } });

    const res = await attention(seller.auth);

    expect(res.body.data.items[0].commodity.name).toBe('Milk');
  });

  it('has no counts endpoint any more (the address is read as a bad id: 400)', async () => {
    const me = await person(true);

    expect((await send('get', '/enquiries/counts', me.auth)).status).toBe(400);
  });
});
