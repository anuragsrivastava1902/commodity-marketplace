import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../../app';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { createTestUser } from '../../../tests/helpers/factories';
import { person, send } from '../../../tests/helpers/listings';
import { ALERTS_PER_HOUR, resetAlertCounters, sendToUser } from './push.service';

// The real push library is never used in tests: this is a fake that records what would be sent.
const webpush = vi.hoisted(() => ({
  setVapidDetails: vi.fn(),
  sendNotification: vi.fn(),
  generateVAPIDKeys: vi.fn(),
}));
vi.mock('web-push', () => ({ default: webpush }));

const KEY = 'A'.repeat(87);
const ORIGINAL = {
  PUSH_ENABLED: env.PUSH_ENABLED,
  VAPID_PUBLIC_KEY: env.VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY: env.VAPID_PRIVATE_KEY,
  VAPID_SUBJECT: env.VAPID_SUBJECT,
};

function turnPushOn() {
  Object.assign(env, {
    PUSH_ENABLED: true,
    VAPID_PUBLIC_KEY: KEY,
    VAPID_PRIVATE_KEY: 'B'.repeat(43),
    VAPID_SUBJECT: 'mailto:alerts@example.com',
  });
}

beforeEach(() => {
  turnPushOn();
  resetAlertCounters();
  webpush.sendNotification.mockReset();
  webpush.sendNotification.mockResolvedValue({ statusCode: 201 });
  webpush.setVapidDetails.mockReset();
});

afterEach(() => {
  Object.assign(env, ORIGINAL);
});

const device = (n: number, over: Record<string, unknown> = {}) => ({
  endpoint: `https://push.example.com/device/${n}`,
  keys: { p256dh: `p256dh${n}`, auth: `auth${n}` },
  language: 'en',
  ...over,
});
const subscribe = (auth: string | null, body: unknown) =>
  send('post', '/push/subscriptions', auth, body);

// `send` has no delete, so this one uses supertest directly.
function unsubscribe(auth: string | null, body: unknown) {
  const req = request(app).delete('/api/v1/push/subscriptions');
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
}

describe('GET /push/config', () => {
  it('says push is on and gives the public key, without a login', async () => {
    const res = await send('get', '/push/config', null);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ enabled: true, publicKey: KEY });
    // The private key and the subject never leave the server.
    expect(JSON.stringify(res.body)).not.toContain('BBBB');
    expect(JSON.stringify(res.body)).not.toContain('mailto');
  });

  it('says push is off, with an empty key, when the server has no keys', async () => {
    Object.assign(env, { PUSH_ENABLED: false });

    const res = await send('get', '/push/config', null);

    expect(res.body.data).toEqual({ enabled: false, publicKey: '' });
  });
});

describe('POST /push/subscriptions', () => {
  it('gives 401 without a login and saves nothing', async () => {
    expect((await subscribe(null, device(1))).status).toBe(401);
    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it('saves the device of the logged-in person (the person comes from the login, not the body)', async () => {
    const me = await person(false);
    const other = await person(false);

    const res = await send('post', '/push/subscriptions', me.auth, {
      ...device(1, { language: 'hi' }),
      userId: other.user.id,
    });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ ok: true });
    const row = await prisma.pushSubscription.findFirstOrThrow();
    expect(row).toMatchObject({
      userId: me.user.id,
      endpoint: 'https://push.example.com/device/1',
      p256dh: 'p256dh1',
      auth: 'auth1',
      language: 'hi',
    });
  });

  it('updates the same device (one row), for example when the language changes', async () => {
    const me = await person(false);
    await subscribe(me.auth, device(1));

    await subscribe(me.auth, device(1, { language: 'hi' }));

    expect(await prisma.pushSubscription.count()).toBe(1);
    expect((await prisma.pushSubscription.findFirstOrThrow()).language).toBe('hi');
  });

  it('moves a device to the next person who turns alerts on there (a shared phone)', async () => {
    const first = await person(false);
    const second = await person(false);
    await subscribe(first.auth, device(1));

    await subscribe(second.auth, device(1));

    const rows = await prisma.pushSubscription.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0].userId).toBe(second.user.id);
  });

  it('keeps at most 5 devices for a person: the oldest is removed', async () => {
    const me = await person(false);
    for (let n = 1; n <= 6; n++) {
      await subscribe(me.auth, device(n));
      // Give each row its own time, so "oldest" is clear.
      await prisma.pushSubscription.updateMany({
        where: { endpoint: device(n).endpoint },
        data: { createdAt: new Date(Date.UTC(2026, 0, n)) },
      });
    }

    const rows = await prisma.pushSubscription.findMany({ orderBy: { createdAt: 'asc' } });

    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.endpoint)).not.toContain(device(1).endpoint);
    expect(rows.map((r) => r.endpoint)).toContain(device(6).endpoint);
  });

  it('cuts a very long browser text', async () => {
    const me = await person(false);

    await send('post', '/push/subscriptions', me.auth, device(1));
    await prisma.pushSubscription.updateMany({ data: { userAgent: null } });
    await request(app)
      .post('/api/v1/push/subscriptions')
      .set('Authorization', me.auth)
      .set('User-Agent', 'x'.repeat(2000))
      .send(device(1));

    expect((await prisma.pushSubscription.findFirstOrThrow()).userAgent).toHaveLength(300);
  });

  it.each([
    ['no endpoint', { ...device(1), endpoint: undefined }, 'REQUIRED'],
    ['an http endpoint', device(1, { endpoint: 'http://push.example.com/x' }), 'INVALID'],
    ['an endpoint that is not an address', device(1, { endpoint: 'not a url' }), 'INVALID'],
    [
      'an endpoint of 501 letters',
      device(1, { endpoint: `https://p.example.com/${'a'.repeat(490)}` }),
      'TOO_LONG',
    ],
    ['no keys', { ...device(1), keys: undefined }, 'REQUIRED'],
    ['no p256dh', device(1, { keys: { auth: 'abc' } }), 'REQUIRED'],
    ['a key with a wrong letter', device(1, { keys: { p256dh: 'ab cd', auth: 'abc' } }), 'INVALID'],
    ['no language', { ...device(1), language: undefined }, 'REQUIRED'],
    ['a language we do not have', device(1, { language: 'fr' }), 'INVALID'],
  ])('gives 400 for %s', async (_name, body, code) => {
    const me = await person(false);

    const res = await subscribe(me.auth, body);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.error.details)).toContain(code);
    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it('gives 409 PUSH_OFF when the server has no keys', async () => {
    Object.assign(env, { PUSH_ENABLED: false });
    const me = await person(false);

    const res = await subscribe(me.auth, device(1));

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body.error.details)).toContain('PUSH_OFF');
    expect(await prisma.pushSubscription.count()).toBe(0);
  });

  it('gives 401 to a disabled person', async () => {
    const me = await person(false);
    await prisma.user.update({ where: { id: me.user.id }, data: { isActive: false } });

    expect((await subscribe(me.auth, device(1))).status).toBe(401);
  });
});

describe('DELETE /push/subscriptions', () => {
  it('removes my own device', async () => {
    const me = await person(false);
    await subscribe(me.auth, device(1));
    await subscribe(me.auth, device(2));

    const res = await unsubscribe(me.auth, { endpoint: device(1).endpoint });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ ok: true });
    const rows = await prisma.pushSubscription.findMany();
    expect(rows.map((r) => r.endpoint)).toEqual([device(2).endpoint]);
  });

  it('does not remove the device of another person, and answers the same (nothing is leaked)', async () => {
    const me = await person(false);
    const other = await person(false);
    await subscribe(other.auth, device(1));

    const res = await unsubscribe(me.auth, { endpoint: device(1).endpoint });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ ok: true });
    expect(await prisma.pushSubscription.count()).toBe(1);
  });

  it('says ok for a device that is not there, 401 without a login and 400 for a bad endpoint', async () => {
    const me = await person(false);

    expect((await unsubscribe(me.auth, { endpoint: device(9).endpoint })).status).toBe(200);
    expect((await unsubscribe(null, { endpoint: device(9).endpoint })).status).toBe(401);
    expect((await unsubscribe(me.auth, { endpoint: 'nope' })).status).toBe(400);
    expect((await unsubscribe(me.auth, {})).status).toBe(400);
  });

  it('works also when push is off on the server (a person can always turn it off)', async () => {
    const me = await person(false);
    await subscribe(me.auth, device(1));
    Object.assign(env, { PUSH_ENABLED: false });

    const res = await unsubscribe(me.auth, { endpoint: device(1).endpoint });

    expect(res.status).toBe(200);
    expect(await prisma.pushSubscription.count()).toBe(0);
  });
});

describe('POST /push/subscriptions/check', () => {
  const check = (auth: string | null, body: unknown) =>
    send('post', '/push/subscriptions/check', auth, body);

  it('says mine: true for my device, and false for a device of another person or an unknown one', async () => {
    const me = await person(false);
    const other = await person(false);
    await subscribe(me.auth, device(1));
    await subscribe(other.auth, device(2));

    expect((await check(me.auth, { endpoint: device(1).endpoint })).body.data).toEqual({
      mine: true,
    });
    expect((await check(me.auth, { endpoint: device(2).endpoint })).body.data).toEqual({
      mine: false,
    });
    expect((await check(me.auth, { endpoint: device(9).endpoint })).body.data).toEqual({
      mine: false,
    });
  });

  it('changes nothing, gives 401 without a login and 400 for a bad endpoint', async () => {
    const me = await person(false);
    await subscribe(me.auth, device(1));

    await check(me.auth, { endpoint: device(1).endpoint });

    expect(await prisma.pushSubscription.count()).toBe(1);
    expect((await check(null, { endpoint: device(1).endpoint })).status).toBe(401);
    expect((await check(me.auth, { endpoint: 'nope' })).status).toBe(400);
    expect((await check(me.auth, {})).status).toBe(400);
  });

  it('works also when push is off on the server', async () => {
    const me = await person(false);
    await subscribe(me.auth, device(1));
    Object.assign(env, { PUSH_ENABLED: false });

    const res = await check(me.auth, { endpoint: device(1).endpoint });

    expect(res.status).toBe(200);
  });
});

describe('POST /push/test', () => {
  it('sends a test alert to my devices only, with the title, the text, the link and the tag', async () => {
    const me = await person(false);
    const other = await person(false);
    await subscribe(me.auth, device(1));
    await subscribe(me.auth, device(2));
    await subscribe(other.auth, device(3));

    const res = await send('post', '/push/test', me.auth);

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ devices: 2 });
    const endpoints = webpush.sendNotification.mock.calls.map(([sub]) => sub.endpoint).sort();
    expect(endpoints).toEqual([device(1).endpoint, device(2).endpoint]);
    const [sub, payload, options] = webpush.sendNotification.mock.calls[0];
    expect(sub.keys).toEqual({ p256dh: expect.any(String), auth: expect.any(String) });
    expect(JSON.parse(payload)).toEqual({
      title: 'Village Commodity Marketplace',
      body: 'Alerts are working on this phone.',
      url: '/account',
      tag: 'push-test',
    });
    expect(options).toMatchObject({ TTL: 86400, urgency: 'high', timeout: 5000 });
  });

  it('gives 409 NO_DEVICE when I have no device, 409 PUSH_OFF when off, and 401 without a login', async () => {
    const me = await person(false);

    const none = await send('post', '/push/test', me.auth);
    expect(none.status).toBe(409);
    expect(JSON.stringify(none.body.error.details)).toContain('NO_DEVICE');

    Object.assign(env, { PUSH_ENABLED: false });
    const off = await send('post', '/push/test', me.auth);
    expect(off.status).toBe(409);
    expect(JSON.stringify(off.body.error.details)).toContain('PUSH_OFF');

    expect((await send('post', '/push/test', null)).status).toBe(401);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });
});

describe('the sender (sendToUser)', () => {
  const payload = { title: 'T', body: 'B', url: '/enquiries/1', tag: 'e1' };

  async function twoDevices() {
    const user = await createTestUser();
    const a = await prisma.pushSubscription.create({
      data: {
        userId: user.id,
        endpoint: 'https://p.example.com/a',
        p256dh: 'k1',
        auth: 'a1',
        language: 'en',
      },
    });
    const b = await prisma.pushSubscription.create({
      data: {
        userId: user.id,
        endpoint: 'https://p.example.com/b',
        p256dh: 'k2',
        auth: 'a2',
        language: 'hi',
      },
    });
    return { user, a, b };
  }

  it('sends to every device of the person and saves the time of the success', async () => {
    const { user, a, b } = await twoDevices();

    const sent = await sendToUser(user.id, payload);

    expect(sent).toBe(2);
    expect(webpush.sendNotification).toHaveBeenCalledTimes(2);
    expect(webpush.setVapidDetails).toHaveBeenCalledWith(
      'mailto:alerts@example.com',
      KEY,
      'B'.repeat(43),
    );
    for (const id of [a.id, b.id]) {
      expect(
        (await prisma.pushSubscription.findUniqueOrThrow({ where: { id } })).lastSuccessAt,
      ).not.toBeNull();
    }
  });

  it.each([404, 410])(
    'deletes a device when the push service says %s (it is gone)',
    async (status) => {
      const { user, a, b } = await twoDevices();
      webpush.sendNotification.mockImplementation(async (sub: { endpoint: string }) => {
        if (sub.endpoint === a.endpoint)
          throw Object.assign(new Error('gone'), { statusCode: status });
        return { statusCode: 201 };
      });

      const sent = await sendToUser(user.id, payload);

      expect(sent).toBe(1);
      const left = await prisma.pushSubscription.findMany();
      expect(left.map((r) => r.id)).toEqual([b.id]);
    },
  );

  it('keeps a device after another failure and counts it', async () => {
    const { user, a } = await twoDevices();
    webpush.sendNotification.mockRejectedValue(
      Object.assign(new Error('busy'), { statusCode: 500 }),
    );

    const sent = await sendToUser(user.id, payload);

    expect(sent).toBe(0);
    expect(await prisma.pushSubscription.count()).toBe(2);
    const row = await prisma.pushSubscription.findUniqueOrThrow({ where: { id: a.id } });
    expect(row.lastFailureAt).not.toBeNull();
    expect(row.lastSuccessAt).toBeNull();
  });

  it('never throws, also for a network error with no status, a strange error and a database problem', async () => {
    const { user } = await twoDevices();
    webpush.sendNotification.mockRejectedValue(new Error('network down'));
    await expect(sendToUser(user.id, payload)).resolves.toBe(0);

    webpush.sendNotification.mockRejectedValue('a text, not an error');
    await expect(sendToUser(user.id, payload)).resolves.toBe(0);

    webpush.sendNotification.mockResolvedValue({});
    const spy = vi
      .spyOn(prisma.pushSubscription, 'findMany')
      .mockRejectedValueOnce(new Error('db'));
    await expect(sendToUser(user.id, payload)).resolves.toBe(0);
    spy.mockRestore();
  });

  it('sends nothing when push is off, or when the person has no device', async () => {
    const { user } = await twoDevices();
    const nobody = await createTestUser();

    expect(await sendToUser(nobody.id, payload)).toBe(0);
    Object.assign(env, { PUSH_ENABLED: false });
    expect(await sendToUser(user.id, payload)).toBe(0);
    expect(webpush.sendNotification).not.toHaveBeenCalled();
  });

  it(`stops after ${ALERTS_PER_HOUR} alerts to one person in an hour, and counts each person alone`, async () => {
    const { user } = await twoDevices();
    const other = await createTestUser();
    await prisma.pushSubscription.create({
      data: {
        userId: other.id,
        endpoint: 'https://p.example.com/o',
        p256dh: 'k',
        auth: 'a',
        language: 'en',
      },
    });
    const start = new Date('2026-12-26T10:00:00Z');

    for (let i = 0; i < ALERTS_PER_HOUR; i++) {
      expect(await sendToUser(user.id, payload, start), `alert ${i + 1}`).toBe(2);
    }
    expect(await sendToUser(user.id, payload, start)).toBe(0);
    expect(await sendToUser(other.id, payload, start)).toBe(1);
    // An hour later it works again.
    expect(await sendToUser(user.id, payload, new Date(start.getTime() + 61 * 60 * 1000))).toBe(2);
  });
});

describe('the database rules', () => {
  it('refuses a language we do not have, and a second row with the same endpoint', async () => {
    const user = await createTestUser();
    const base = { userId: user.id, p256dh: 'k', auth: 'a' };

    await expect(
      prisma.pushSubscription.create({
        data: { ...base, endpoint: 'https://p.example.com/1', language: 'fr' },
      }),
    ).rejects.toThrow();
    await prisma.pushSubscription.create({
      data: { ...base, endpoint: 'https://p.example.com/1', language: 'en' },
    });
    await expect(
      prisma.pushSubscription.create({
        data: { ...base, endpoint: 'https://p.example.com/1', language: 'hi' },
      }),
    ).rejects.toThrow();
  });

  it('does not let a person with devices be deleted', async () => {
    const user = await createTestUser();
    await prisma.pushSubscription.create({
      data: {
        userId: user.id,
        endpoint: 'https://p.example.com/1',
        p256dh: 'k',
        auth: 'a',
        language: 'en',
      },
    });

    await expect(prisma.user.delete({ where: { id: user.id } })).rejects.toThrow();
  });
});

describe('the documentation', () => {
  it('lists the five push endpoints and says an alert is a help, not a promise', () => {
    const paths = buildOpenApiDocument().paths ?? {};

    expect(paths['/api/v1/push/config']).toHaveProperty('get');
    expect(paths['/api/v1/push/subscriptions']).toHaveProperty('post');
    expect(paths['/api/v1/push/subscriptions']).toHaveProperty('delete');
    expect(paths['/api/v1/push/test']).toHaveProperty('post');
    expect(paths['/api/v1/push/subscriptions/check']).toHaveProperty('post');
    expect(JSON.stringify(paths['/api/v1/push/config'])).toContain('not a promise');
  });
});
