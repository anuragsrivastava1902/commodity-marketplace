import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { createTestListing, createTestRequirement } from '../../../tests/helpers/factories';
import { makeMilk, person, send } from '../../../tests/helpers/listings';
import { resetAlertCounters } from '../push/push.service';
import { SENTENCES } from '../push/pushText';

// The real push library is never used in tests: this fake records what would be sent.
const webpush = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
  generateVAPIDKeys: vi.fn(),
}));
vi.mock('web-push', () => ({ default: webpush }));

const ORIGINAL = {
  PUSH_ENABLED: env.PUSH_ENABLED,
  VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: env.VAPID_SUBJECT,
};

beforeEach(() => {
  Object.assign(env, {
    PUSH_ENABLED: true,
    VAPID_PUBLIC_KEY: 'A'.repeat(87),
    VAPID_PRIVATE_KEY: 'B'.repeat(43),
    VAPID_SUBJECT: 'mailto:alerts@example.com',
  });
  resetAlertCounters();
  webpush.sendNotification.mockReset();
  webpush.sendNotification.mockResolvedValue({ statusCode: 201 });
});

afterEach(() => {
  Object.assign(env, ORIGINAL);
});

async function setup() {
  const { commodity } = await makeMilk();
  await prisma.commodity.update({ where: { id: commodity.id }, data: { nameHi: 'दूध' } });
  const seller = await person(true, { name: 'Shree Dairy' });
  const buyer = await person(true, { name: 'City Sweets' });
  const listing = await createTestListing({
    organisationId: seller.organisation!.id,
    commodityId: commodity.id,
    quantityAvailable: 80,
    status: 'ACTIVE',
    publishedAt: new Date(),
  });
  const requirement = await createTestRequirement({
    organisationId: buyer.organisation!.id,
    commodityId: commodity.id,
  });
  return { seller, buyer, listing, requirement };
}

async function addDevice(userId: string, n: number, language: 'en' | 'hi' = 'en') {
  return prisma.pushSubscription.create({
    data: {
      userId,
      endpoint: `https://push.example.com/d/${userId.slice(-6)}-${n}`,
      p256dh: 'k',
      auth: 'a',
      language,
    },
  });
}

const ask = (auth: string, sourceId: string, extra: object = {}) =>
  send('post', '/enquiries', auth, { sourceType: 'SUPPLY', sourceId, quantity: 20, ...extra });
const offer = (auth: string, sourceId: string, extra: object = {}) =>
  send('post', '/enquiries', auth, { sourceType: 'REQUIREMENT', sourceId, quantity: 30, ...extra });
const respond = (auth: string, id: string) =>
  send('post', `/enquiries/${id}/respond`, auth, { response: 'Yes' });

// Alerts are sent in the background, so a test waits for them, and for a "nothing was sent"
// check it waits a moment more.
const sent = () =>
  webpush.sendNotification.mock.calls.map(([sub, payload]) => ({
    endpoint: sub.endpoint as string,
    alert: JSON.parse(payload as string) as {
      title: string;
      body: string;
      url: string;
      tag: string;
    },
  }));
const waitForAlerts = (count: number) =>
  vi.waitFor(() => expect(webpush.sendNotification).toHaveBeenCalledTimes(count), {
    timeout: 3000,
  });
const settle = () => new Promise((resolve) => setTimeout(resolve, 200));

describe('a new enquiry alerts the business that was asked', () => {
  it('sends "wants" for an enquiry on stock, to the owner of the stock and not to the sender', async () => {
    const { seller, buyer, listing } = await setup();
    const sellerDevice = await addDevice(seller.user.id, 1);
    await addDevice(buyer.user.id, 1);

    const res = await ask(buyer.auth, listing.id);

    expect(res.status).toBe(201);
    await waitForAlerts(1);
    await settle();
    expect(sent()).toHaveLength(1);
    expect(sent()[0].endpoint).toBe(sellerDevice.endpoint);
    expect(sent()[0].alert).toEqual({
      title: 'New enquiry',
      body: 'City Sweets wants 20 Litre Milk',
      url: `/enquiries/${res.body.data.enquiry.id}`,
      tag: `enquiry-${res.body.data.enquiry.id}`,
    });
  });

  it('sends "can supply" for an offer on a requirement, to the buyer', async () => {
    const { seller, buyer, requirement } = await setup();
    await addDevice(buyer.user.id, 1);

    await offer(seller.auth, requirement.id);

    await waitForAlerts(1);
    expect(sent()[0].alert.body).toBe('Shree Dairy can supply 30 Litre Milk');
  });

  it('has no amount in the words when the person did not say how much', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    await addDevice(seller.user.id, 1);
    await addDevice(buyer.user.id, 1);

    await send('post', '/enquiries', buyer.auth, { sourceType: 'SUPPLY', sourceId: listing.id });
    await send('post', '/enquiries', seller.auth, {
      sourceType: 'REQUIREMENT',
      sourceId: requirement.id,
    });

    await waitForAlerts(2);
    const bodies = sent()
      .map((s) => s.alert.body)
      .sort();
    expect(bodies).toEqual(['City Sweets asked about Milk', 'Shree Dairy can supply Milk']);
  });

  it('uses the name of the person when the sender has no business', async () => {
    const { seller, listing } = await setup();
    await addDevice(seller.user.id, 1);
    const asker = await person(false);

    await ask(asker.auth, listing.id);

    await waitForAlerts(1);
    expect(sent()[0].alert.body).toBe(`${asker.user.name} wants 20 Litre Milk`);
  });

  it('writes each device in its own language, with the Hindi names', async () => {
    const { seller, buyer, listing } = await setup();
    const en = await addDevice(seller.user.id, 1, 'en');
    const hi = await addDevice(seller.user.id, 2, 'hi');
    await prisma.unit.updateMany({ data: { nameHi: 'लीटर' } });

    await ask(buyer.auth, listing.id);

    await waitForAlerts(2);
    const byEndpoint = Object.fromEntries(sent().map((s) => [s.endpoint, s.alert]));
    expect(byEndpoint[en.endpoint]).toMatchObject({
      title: 'New enquiry',
      body: 'City Sweets wants 20 Litre Milk',
    });
    expect(byEndpoint[hi.endpoint]).toMatchObject({
      title: 'नई पूछताछ',
      body: 'City Sweets को 20 लीटर दूध चाहिए',
    });
  });

  it('sends to every device of the person, and to nobody who has no device', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);
    await addDevice(seller.user.id, 2);
    await addDevice(seller.user.id, 3);

    await ask(buyer.auth, listing.id);
    await waitForAlerts(3);

    const nobody = await person(true);
    const other = await createTestListing({
      organisationId: nobody.organisation!.id,
      commodityId: (await prisma.commodity.findFirstOrThrow()).id,
      status: 'ACTIVE',
      publishedAt: new Date(),
    });
    await ask(buyer.auth, other.id);
    await settle();
    expect(webpush.sendNotification).toHaveBeenCalledTimes(3);
  });
});

describe('a new reply alerts the person who asked', () => {
  it('sends "replied to your enquiry" to the buyer and not to the seller who replied', async () => {
    const { seller, buyer, listing } = await setup();
    const buyerDevice = await addDevice(buyer.user.id, 1);
    const sellerDevice = await addDevice(seller.user.id, 1);
    const made = await ask(buyer.auth, listing.id);
    await waitForAlerts(1);
    webpush.sendNotification.mockClear();

    await respond(seller.auth, made.body.data.enquiry.id);

    await waitForAlerts(1);
    await settle();
    expect(sent()).toHaveLength(1);
    expect(sent()[0].endpoint).toBe(buyerDevice.endpoint);
    expect(sent()[0].endpoint).not.toBe(sellerDevice.endpoint);
    expect(sent()[0].alert).toEqual({
      title: 'New reply',
      body: 'Shree Dairy replied to your enquiry about Milk',
      url: `/enquiries/${made.body.data.enquiry.id}`,
      tag: `enquiry-${made.body.data.enquiry.id}`,
    });
  });

  it('says "your offer" when the reply is to an offer on a requirement', async () => {
    const { seller, buyer, requirement } = await setup();
    await addDevice(seller.user.id, 1, 'hi');
    const made = await offer(seller.auth, requirement.id);
    await settle();
    webpush.sendNotification.mockClear();

    await respond(buyer.auth, made.body.data.enquiry.id);

    await waitForAlerts(1);
    expect(sent()[0].alert.body).toBe('City Sweets ने दूध की आपकी पेशकश का जवाब दिया');
    expect(sent()[0].alert.title).toBe('नया जवाब');
  });
});

describe('when nothing should be sent', () => {
  it('sends nothing when push is off on the server, and the enquiry still works', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);
    Object.assign(env, { PUSH_ENABLED: false });

    const res = await ask(buyer.auth, listing.id);
    await settle();

    expect(res.status).toBe(201);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it('sends nothing for an enquiry that is refused (own post, wrong quantity, already waiting, closed source)', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);
    await addDevice(buyer.user.id, 1);

    expect((await ask(seller.auth, listing.id)).status).toBe(409);
    expect((await ask(buyer.auth, listing.id, { quantity: 0 })).status).toBe(400);
    expect((await ask(buyer.auth, listing.id, { quantity: 81 })).status).toBe(400);
    await prisma.listing.update({ where: { id: listing.id }, data: { status: 'SOLD' } });
    expect((await ask(buyer.auth, listing.id)).status).toBe(409);
    await settle();

    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it('sends only one alert for the first enquiry, none for the refused second one', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);

    expect((await ask(buyer.auth, listing.id)).status).toBe(201);
    expect((await ask(buyer.auth, listing.id)).status).toBe(409);
    await waitForAlerts(1);
    await settle();

    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);
  });

  it('sends nothing for a refused reply, a second reply, or a close', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(buyer.user.id, 1);
    await addDevice(seller.user.id, 1);
    const made = await ask(buyer.auth, listing.id);
    const id = made.body.data.enquiry.id;
    await waitForAlerts(1);
    webpush.sendNotification.mockClear();

    // The sender cannot reply (404), and the sender closing sends nothing.
    expect((await respond(buyer.auth, id)).status).toBe(404);
    expect((await send('post', `/enquiries/${id}/close`, buyer.auth)).status).toBe(200);
    expect((await respond(seller.auth, id)).status).toBe(409);
    await settle();

    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it('sends two replies only once: the second reply is refused and sends nothing', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(buyer.user.id, 1);
    const id = (await ask(buyer.auth, listing.id)).body.data.enquiry.id;
    await settle();
    webpush.sendNotification.mockClear();

    expect((await respond(seller.auth, id)).status).toBe(200);
    expect((await respond(seller.auth, id)).status).toBe(409);
    await waitForAlerts(1);
    await settle();

    expect(webpush.sendNotification).toHaveBeenCalledTimes(1);
  });
});

describe('a problem with the alert never changes the answer', () => {
  it('still saves the enquiry and the reply when the push service fails (500) and when it throws a strange error', async () => {
    const { seller, buyer, listing, requirement } = await setup();
    await addDevice(seller.user.id, 1);
    await addDevice(buyer.user.id, 1);
    webpush.sendNotification.mockRejectedValueOnce(
      Object.assign(new Error('busy'), { statusCode: 500 }),
    );
    webpush.sendNotification.mockRejectedValueOnce('a text, not an error');

    const first = await ask(buyer.auth, listing.id);
    const second = await offer(seller.auth, requirement.id);
    await settle();

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(await prisma.enquiry.count()).toBe(2);
    const reply = await respond(seller.auth, first.body.data.enquiry.id);
    expect(reply.status).toBe(200);
    expect(reply.body.data.enquiry.status).toBe('RESPONDED');
  });

  it('answers at once even when the push service never answers', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);
    webpush.sendNotification.mockReturnValue(new Promise(() => undefined));
    const started = Date.now();

    const res = await ask(buyer.auth, listing.id);

    expect(res.status).toBe(201);
    expect(Date.now() - started).toBeLessThan(2000);
    // The reply is not held back either.
    const id = res.body.data.enquiry.id;
    const replied = await respond(seller.auth, id);
    expect(replied.status).toBe(200);
  });

  it('still saves the enquiry when the database cannot find the members for the alert', async () => {
    const { seller, buyer, listing } = await setup();
    await addDevice(seller.user.id, 1);
    const spy = vi
      .spyOn(prisma.organisationMember, 'findMany')
      .mockRejectedValueOnce(new Error('database problem'));

    const res = await ask(buyer.auth, listing.id);
    await settle();
    spy.mockRestore();

    expect(res.status).toBe(201);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it('removes a device that the push service says is gone (410) while the enquiry works', async () => {
    const { seller, buyer, listing } = await setup();
    const device = await addDevice(seller.user.id, 1);
    webpush.sendNotification.mockRejectedValue(
      Object.assign(new Error('gone'), { statusCode: 410 }),
    );

    const res = await ask(buyer.auth, listing.id);

    expect(res.status).toBe(201);
    await vi.waitFor(async () =>
      expect(await prisma.pushSubscription.findUnique({ where: { id: device.id } })).toBeNull(),
    );
  });
});

describe('the words of the alert are the words of the Home banner', () => {
  const locale = (language: 'en' | 'hi') =>
    JSON.parse(
      readFileSync(`${process.cwd()}/../frontend/src/locales/${language}.json`, 'utf8'),
    ) as {
      home: { enquiries: Record<string, string> };
    };

  it.each(['en', 'hi'] as const)('has the same six sentences as the website (%s)', (language) => {
    const site = locale(language).home.enquiries;
    const alerts = SENTENCES[language];

    for (const key of [
      'wants',
      'askedAbout',
      'canSupply',
      'canSupplyNoAmount',
      'repliedToEnquiry',
      'repliedToOffer',
    ] as const) {
      expect(alerts[key], key).toBe(site[key]);
    }
  });
});
