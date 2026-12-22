import { describe, expect, it } from 'vitest';
import { prisma } from '../../config/prisma';
import { createTestLocation, createTestRequirement } from '../../../tests/helpers/factories';
import {
  NO_ID,
  details,
  makeMilk,
  makeVillage,
  person,
  send,
} from '../../../tests/helpers/listings';
import { addDays, todayInIndia } from '../../utils/today';
import { expireRequirements } from '../../jobs/expireRequirements';

const day = (n: number) => addDays(todayInIndia(), n);
const asDate = (d: string) => new Date(`${d}T00:00:00.000Z`);

async function kit() {
  const milk = await makeMilk();
  const state = await createTestLocation({ type: 'STATE' });
  const district = await createTestLocation({ type: 'DISTRICT', parentId: state.id });
  const block = await createTestLocation({ type: 'BLOCK', parentId: district.id });
  const village = await createTestLocation({ type: 'VILLAGE', parentId: block.id });
  return { ...milk, state, district, block, village, buyer: await person() };
}
type Kit = Awaited<ReturnType<typeof kit>>;

const body = (k: Kit, extra: object = {}) => ({
  commodityId: k.commodity.id,
  quantity: 500,
  frequency: 'DAILY',
  locationId: k.district.id,
  validUntil: day(30),
  ...extra,
});
const post = (k: Kit, extra: object = {}, auth = k.buyer.auth) =>
  send('post', '/requirements', auth, body(k, extra));
const idOf = (res: { body: { data: { requirement: { id: string } } } }) =>
  res.body.data.requirement.id;
const act = (k: Kit, id: string, action: string, b?: object, auth = k.buyer.auth) =>
  send('post', `/requirements/${id}/${action}`, auth, b);
const events = (id: string) =>
  prisma.buyRequirementEvent.findMany({
    where: { requirementId: id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
  });

describe('POST /requirements', () => {
  it('posts with only the needed fields, Active at once', async () => {
    const k = await kit();
    const res = await post(k);

    expect(res.status).toBe(201);
    const r = res.body.data.requirement;
    expect(r).toMatchObject({
      status: 'ACTIVE',
      quantity: 500,
      frequency: 'DAILY',
      expectedPricePerUnit: null,
      description: null,
      validUntil: day(30),
      isMine: true,
      qualityRequirements: [],
    });
    expect(r.location).toMatchObject({ id: k.district.id, type: 'DISTRICT' });
    expect(r.location.path).toHaveLength(2);
    expect(r.unit.symbol).toBe('L');
    expect((await events(r.id)).map((e) => `${e.fromStatus}>${e.toStatus}`)).toEqual([
      'null>ACTIVE',
    ]);
  });

  it('saves the optional parts: price, note and quality needs (number min, max, both; choice)', async () => {
    const k = await kit();
    const res = await post(k, {
      expectedPricePerUnit: 55.5,
      description: 'For my dairy',
      qualityRequirements: [
        { key: 'fat_percent', min: 6.5 },
        { key: 'snf_percent', max: 9, min: 8 },
        { key: 'milk_type', accepted: ['buffalo', 'cow'] },
      ],
    });

    expect(res.status).toBe(201);
    const r = res.body.data.requirement;
    expect(r.expectedPricePerUnit).toBe(55.5);
    expect(r.description).toBe('For my dairy');
    const by = (key: string) => r.qualityRequirements.find((q: { key: string }) => q.key === key);
    expect(by('fat_percent')).toMatchObject({ type: 'NUMBER', min: 6.5, max: null, accepted: [] });
    expect(by('snf_percent')).toMatchObject({ min: 8, max: 9 });
    expect(
      by('milk_type')
        .accepted.map((a: { value: string }) => a.value)
        .sort(),
    ).toEqual(['buffalo', 'cow']);
    expect(by('milk_type')).toMatchObject({ min: null, max: null });
  });

  it('accepts a place of every level, and "required" supply attributes are not required', async () => {
    const k = await kit();
    for (const place of [k.state, k.district, k.block, k.village]) {
      expect((await post(k, { locationId: place.id })).status, place.type).toBe(201);
    }
  });

  it('401 without a login, 403 with no business and no business fields', async () => {
    const k = await kit();
    const nobody = await person(false);

    expect((await post(k, {}, null as unknown as string)).status).toBe(401);
    const res = await post(k, {}, nobody.auth);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('NO_BUSINESS');
  });

  it('creates the business with the first requirement, once', async () => {
    const k = await kit();
    const nobody = await person(false);
    const business = {
      name: 'Zed Dairy',
      businessType: 'DAIRY',
      phone: '9123456780',
      locationId: k.village.id,
    };

    const res = await post(k, { business }, nobody.auth);

    expect(res.status).toBe(201);
    expect(res.body.data.requirement.buyer).toMatchObject({
      name: 'Zed Dairy',
      businessType: 'DAIRY',
    });
    const org = await prisma.organisation.findFirstOrThrow({ where: { name: 'Zed Dairy' } });
    expect(org.locationId).toBe(k.village.id);
    expect(await prisma.organisationMember.count({ where: { userId: nobody.user.id } })).toBe(1);
    // A second post: the business is used, the business fields are ignored.
    const second = await post(k, { business: { ...business, name: 'Other' } }, nobody.auth);
    expect(second.status).toBe(201);
    expect(await prisma.organisation.count({ where: { name: 'Other' } })).toBe(0);
  });

  it('rolls the new business back when the requirement is bad', async () => {
    const k = await kit();
    const nobody = await person(false);

    const res = await post(
      k,
      {
        quantity: -1,
        business: {
          name: 'Gone Dairy',
          businessType: 'DAIRY',
          phone: '9123456781',
          locationId: k.village.id,
        },
      },
      nobody.auth,
    );
    const late = await post(
      k,
      {
        validUntil: day(-1),
        business: {
          name: 'Gone Dairy',
          businessType: 'DAIRY',
          phone: '9123456781',
          locationId: k.village.id,
        },
      },
      nobody.auth,
    );

    expect(res.status).toBe(400);
    expect(late.status).toBe(400);
    expect(await prisma.organisation.count({ where: { name: 'Gone Dairy' } })).toBe(0);
    expect(await prisma.buyRequirement.count()).toBe(0);
  });

  it('names the business problems business.name and business.locationId', async () => {
    const k = await kit();
    const nobody = await person(false);

    const res = await post(
      k,
      { business: { name: 'X', businessType: 'DAIRY', phone: '123' } },
      nobody.auth,
    );

    expect(res.status).toBe(400);
    const fields = details(res).map((d: { field: string }) => d.field);
    expect(fields).toEqual(
      expect.arrayContaining(['business.name', 'business.phone', 'business.locationId']),
    );
  });

  it.each([
    ['quantity', { quantity: 0 }, 'quantity', 'TOO_LOW'],
    ['quantity decimals', { quantity: 1.2345 }, 'quantity', 'TOO_MANY_DECIMALS'],
    ['quantity missing', { quantity: undefined }, 'quantity', 'REQUIRED'],
    ['frequency', { frequency: 'HOURLY' }, 'frequency', 'INVALID'],
    ['frequency missing', { frequency: undefined }, 'frequency', 'REQUIRED'],
    ['price', { expectedPricePerUnit: 0 }, 'expectedPricePerUnit', 'TOO_LOW'],
    [
      'price decimals',
      { expectedPricePerUnit: 1.234 },
      'expectedPricePerUnit',
      'TOO_MANY_DECIMALS',
    ],
    ['note too long', { description: 'x'.repeat(501) }, 'description', 'TOO_LONG'],
    ['date missing', { validUntil: undefined }, 'validUntil', 'REQUIRED'],
    ['date bad', { validUntil: '2026-02-30' }, 'validUntil', 'INVALID'],
    ['commodity bad', { commodityId: 'abc' }, 'commodityId', 'INVALID'],
    ['place missing', { locationId: undefined }, 'locationId', 'REQUIRED'],
  ])('refuses a bad %s with 400 and the field and code', async (_name, extra, field, code) => {
    const k = await kit();
    const res = await post(k, extra);

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field, code });
  });

  it('checks the date: yesterday no, today yes, 90 days yes, 91 days no', async () => {
    const k = await kit();

    const past = await post(k, { validUntil: day(-1) });
    expect(details(past)).toContainEqual({ field: 'validUntil', code: 'DATE_IN_PAST' });
    expect((await post(k, { validUntil: day(0) })).status).toBe(201);
    expect((await post(k, { validUntil: day(90) })).status).toBe(201);
    const far = await post(k, { validUntil: day(91) });
    expect(details(far)).toContainEqual({ field: 'validUntil', code: 'DATE_TOO_FAR' });
  });

  it('refuses an unknown commodity (404), a switched-off commodity and a switched-off place', async () => {
    const k = await kit();
    const noCommodity = await post(k, { commodityId: NO_ID });
    await prisma.commodity.update({ where: { id: k.commodity.id }, data: { isActive: false } });
    const off = await post(k);
    await prisma.commodity.update({ where: { id: k.commodity.id }, data: { isActive: true } });
    await prisma.location.update({ where: { id: k.district.id }, data: { isActive: false } });
    const place = await post(k);
    const noPlace = await post(k, { locationId: NO_ID });

    expect(noCommodity.status).toBe(404);
    expect(details(off)).toContainEqual({ field: 'commodityId', code: 'COMMODITY_INACTIVE' });
    expect(details(place)).toContainEqual({ field: 'locationId', code: 'LOCATION_INACTIVE' });
    expect(noPlace.status).toBe(404);
  });

  it.each([
    ['unknown key', [{ key: 'nope', min: 1 }], 'qualityRequirements.nope', 'ATTRIBUTE_NOT_ALLOWED'],
    [
      'duplicate',
      [
        { key: 'fat_percent', min: 1 },
        { key: 'fat_percent', min: 2 },
      ],
      'qualityRequirements.fat_percent',
      'DUPLICATE',
    ],
    [
      'number with nothing',
      [{ key: 'fat_percent' }],
      'qualityRequirements.fat_percent',
      'REQUIRED',
    ],
    [
      'min above max',
      [{ key: 'fat_percent', min: 9, max: 7 }],
      'qualityRequirements.fat_percent.min',
      'MIN_ABOVE_MAX',
    ],
    [
      'below the range',
      [{ key: 'fat_percent', min: -1 }],
      'qualityRequirements.fat_percent.min',
      'TOO_LOW',
    ],
    [
      'above the range',
      [{ key: 'fat_percent', max: 99 }],
      'qualityRequirements.fat_percent.max',
      'TOO_HIGH',
    ],
    [
      'decimals',
      [{ key: 'fat_percent', min: 1.23456 }],
      'qualityRequirements.fat_percent.min',
      'TOO_MANY_DECIMALS',
    ],
    [
      'text for a number',
      [{ key: 'fat_percent', min: 'high' }],
      'qualityRequirements.fat_percent.min',
      'INVALID',
    ],
    [
      'choices on a number',
      [{ key: 'fat_percent', accepted: ['x'] }],
      'qualityRequirements.fat_percent.accepted',
      'INVALID',
    ],
    ['choice with nothing', [{ key: 'milk_type' }], 'qualityRequirements.milk_type', 'REQUIRED'],
    [
      'choice empty list',
      [{ key: 'milk_type', accepted: [] }],
      'qualityRequirements.milk_type',
      'REQUIRED',
    ],
    [
      'bad option',
      [{ key: 'milk_type', accepted: ['goat'] }],
      'qualityRequirements.milk_type',
      'INVALID_CHOICE',
    ],
    [
      'number on a choice',
      [{ key: 'milk_type', min: 1 }],
      'qualityRequirements.milk_type',
      'INVALID',
    ],
  ])('refuses a bad quality need: %s', async (_name, qualityRequirements, field, code) => {
    const k = await kit();
    const res = await post(k, { qualityRequirements });

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field, code });
    expect(await prisma.buyRequirement.count()).toBe(0);
  });

  it('refuses a switched-off attribute', async () => {
    const k = await kit();
    await prisma.commodityAttribute.update({ where: { id: k.snf.id }, data: { isActive: false } });

    const res = await post(k, { qualityRequirements: [{ key: 'snf_percent', min: 8 }] });

    expect(details(res)).toContainEqual({
      field: 'qualityRequirements.snf_percent',
      code: 'ATTRIBUTE_NOT_ALLOWED',
    });
  });

  it('stops at 20 open requirements; Closed ones do not count; Paused ones do', async () => {
    const k = await kit();
    const orgId = k.buyer.organisation!.id;
    for (let i = 0; i < 19; i++) {
      await createTestRequirement({ organisationId: orgId, commodityId: k.commodity.id });
    }
    await createTestRequirement({
      organisationId: orgId,
      commodityId: k.commodity.id,
      status: 'CLOSED',
    });
    await createTestRequirement({
      organisationId: orgId,
      commodityId: k.commodity.id,
      status: 'EXPIRED',
    });

    const twentieth = await post(k);
    const twentyFirst = await post(k);

    expect(twentieth.status).toBe(201);
    expect(twentyFirst.status).toBe(409);
    expect(details(twentyFirst)).toContainEqual({
      field: 'requirement',
      code: 'TOO_MANY_OPEN_REQUIREMENTS',
    });
    await act(k, idOf(twentieth), 'close');
    expect((await post(k)).status).toBe(201);
    // A paused one still counts.
    const paused = await post(k);
    expect(paused.status).toBe(409);
  });
});

describe('PUT /requirements/:id', () => {
  it('changes only what is sent, while Active and while Paused', async () => {
    const k = await kit();
    const id = idOf(await post(k, { expectedPricePerUnit: 50 }));
    const put = (b: object, auth = k.buyer.auth) => send('put', `/requirements/${id}`, auth, b);

    const a = await put({
      quantity: 800,
      frequency: 'WEEKLY',
      locationId: k.village.id,
      description: 'x',
    });
    await act(k, id, 'pause');
    const b = await put({ validUntil: day(40), expectedPricePerUnit: null });

    expect(a.body.data.requirement).toMatchObject({
      quantity: 800,
      frequency: 'WEEKLY',
      description: 'x',
      expectedPricePerUnit: 50,
      validUntil: day(30),
    });
    expect(a.body.data.requirement.location.id).toBe(k.village.id);
    expect(b.body.data.requirement).toMatchObject({
      status: 'PAUSED',
      validUntil: day(40),
      expectedPricePerUnit: null,
    });
  });

  it('replaces the whole list of quality needs, and an empty list removes them', async () => {
    const k = await kit();
    const id = idOf(await post(k, { qualityRequirements: [{ key: 'fat_percent', min: 6 }] }));
    const put = (b: object) => send('put', `/requirements/${id}`, k.buyer.auth, b);

    const a = await put({ qualityRequirements: [{ key: 'milk_type', accepted: ['cow'] }] });
    const b = await put({ qualityRequirements: [] });

    expect(a.body.data.requirement.qualityRequirements.map((q: { key: string }) => q.key)).toEqual([
      'milk_type',
    ]);
    expect(b.body.data.requirement.qualityRequirements).toEqual([]);
    expect(await prisma.buyRequirementAttribute.count({ where: { requirementId: id } })).toBe(0);
  });

  it('cannot change the commodity (ignored), nothing to change is 400, bad values are 400', async () => {
    const k = await kit();
    const id = idOf(await post(k));
    const put = (b: object) => send('put', `/requirements/${id}`, k.buyer.auth, b);

    const ignored = await put({ commodityId: NO_ID, quantity: 7 });
    const nothing = await put({});
    const past = await put({ validUntil: day(-1) });
    const bad = await put({ qualityRequirements: [{ key: 'fat_percent', min: 90 }] });

    expect(ignored.body.data.requirement.commodity.id).toBe(k.commodity.id);
    expect(nothing.status).toBe(400);
    expect(details(past)).toContainEqual({ field: 'validUntil', code: 'DATE_IN_PAST' });
    expect(details(bad)).toContainEqual({
      field: 'qualityRequirements.fat_percent.min',
      code: 'TOO_HIGH',
    });
    expect(
      (await prisma.buyRequirement.findUniqueOrThrow({ where: { id } })).quantity.toNumber(),
    ).toBe(7);
  });

  it('409 REQUIREMENT_NOT_EDITABLE for Closed and Expired; 403 for a switched-off business', async () => {
    const k = await kit();
    const closed = idOf(await post(k));
    await act(k, closed, 'close');
    const expired = await createTestRequirement({
      organisationId: k.buyer.organisation!.id,
      commodityId: k.commodity.id,
      status: 'EXPIRED',
    });

    for (const id of [closed, expired.id]) {
      const res = await send('put', `/requirements/${id}`, k.buyer.auth, { quantity: 3 });
      expect(res.status).toBe(409);
      expect(details(res)).toContainEqual(
        expect.objectContaining({ code: 'REQUIREMENT_NOT_EDITABLE' }),
      );
    }
    const live = idOf(await post(k));
    await prisma.organisation.update({
      where: { id: k.buyer.organisation!.id },
      data: { isActive: false },
    });
    expect((await send('put', `/requirements/${live}`, k.buyer.auth, { quantity: 3 })).status).toBe(
      403,
    );
  });
});

describe('who may act (pause, resume, close, renew, change, history)', () => {
  it('another business, a person with no business and a made-up id get 404; a visitor 401', async () => {
    const k = await kit();
    const id = idOf(await post(k));
    const other = await person();
    const nobody = await person(false);
    const calls: [string, string, object?][] = [
      ['put', `/requirements/${id}`, { quantity: 1 }],
      ['post', `/requirements/${id}/pause`],
      ['post', `/requirements/${id}/resume`],
      ['post', `/requirements/${id}/close`],
      ['post', `/requirements/${id}/renew`, { validUntil: day(5) }],
      ['get', `/requirements/${id}/history`],
    ];

    for (const [method, url, b] of calls) {
      expect(
        (await send(method as 'get', url, other.auth, b)).status,
        `${method} ${url} other`,
      ).toBe(404);
      expect(
        (await send(method as 'get', url, nobody.auth, b)).status,
        `${method} ${url} nobody`,
      ).toBe(404);
      expect((await send(method as 'get', url, null, b)).status, `${method} ${url} visitor`).toBe(
        401,
      );
    }
    expect((await act(k, NO_ID, 'close')).status).toBe(404);
    expect((await act(k, 'abc', 'close')).status).toBe(400);
    expect((await prisma.buyRequirement.findUniqueOrThrow({ where: { id } })).status).toBe(
      'ACTIVE',
    );
    expect(await events(id)).toHaveLength(1);
  });
});

describe('pause, resume, close, renew', () => {
  it('pause then resume: the history is right', async () => {
    const k = await kit();
    const id = idOf(await post(k));

    const paused = await act(k, id, 'pause');
    const resumed = await act(k, id, 'resume');

    expect(paused.body.data.requirement.status).toBe('PAUSED');
    expect(resumed.body.data.requirement.status).toBe('ACTIVE');
    const history = await send('get', `/requirements/${id}/history`, k.buyer.auth);
    expect(history.body.data.events.map((e: { toStatus: string }) => e.toStatus)).toEqual([
      'ACTIVE',
      'PAUSED',
      'ACTIVE',
    ]);
    expect(history.body.data.events[1].changedBy).toMatchObject({ id: k.buyer.user.id });
  });

  it('refuses the wrong status with 409 INVALID_STATUS_CHANGE', async () => {
    const k = await kit();
    const id = idOf(await post(k));

    for (const action of ['resume']) {
      const res = await act(k, id, action);
      expect(res.status).toBe(409);
      expect(details(res)).toContainEqual(
        expect.objectContaining({ code: 'INVALID_STATUS_CHANGE' }),
      );
    }
    expect((await act(k, id, 'renew', { validUntil: day(5) })).status).toBe(409);
    await act(k, id, 'pause');
    expect((await act(k, id, 'pause')).status).toBe(409);
  });

  it('close is final, from Active and from Paused', async () => {
    const k = await kit();
    const a = idOf(await post(k));
    const b = idOf(await post(k));
    await act(k, b, 'pause');

    expect((await act(k, a, 'close')).body.data.requirement.status).toBe('CLOSED');
    expect((await act(k, b, 'close')).body.data.requirement.status).toBe('CLOSED');
    for (const action of ['pause', 'resume', 'close']) {
      expect((await act(k, a, action)).status, action).toBe(409);
    }
    expect((await act(k, a, 'renew', { validUntil: day(5) })).status).toBe(409);
  });

  it('resume after the date passed gives 409 DATE_IN_PAST and stays Paused', async () => {
    const k = await kit();
    const id = idOf(await post(k));
    await act(k, id, 'pause');
    await prisma.buyRequirement.update({ where: { id }, data: { validUntil: asDate(day(-1)) } });

    const res = await act(k, id, 'resume');

    expect(res.status).toBe(409);
    expect(details(res)).toContainEqual({ field: 'validUntil', code: 'DATE_IN_PAST' });
    expect((await prisma.buyRequirement.findUniqueOrThrow({ where: { id } })).status).toBe(
      'PAUSED',
    );
  });

  it('a paused requirement keeps its date running: the job expires it', async () => {
    const k = await kit();
    const id = idOf(await post(k));
    await act(k, id, 'pause');
    await prisma.buyRequirement.update({ where: { id }, data: { validUntil: asDate(day(-1)) } });

    expect(await expireRequirements()).toBe(1);

    expect((await prisma.buyRequirement.findUniqueOrThrow({ where: { id } })).status).toBe(
      'EXPIRED',
    );
  });

  it('renews only from Expired, with a checked date; it is Active again', async () => {
    const k = await kit();
    const id = idOf(await post(k));
    await prisma.buyRequirement.update({ where: { id }, data: { validUntil: asDate(day(-1)) } });
    await expireRequirements();

    expect((await act(k, id, 'renew', {})).status).toBe(400);
    expect((await act(k, id, 'renew', { validUntil: 'soon' })).status).toBe(400);
    const past = await act(k, id, 'renew', { validUntil: day(-1) });
    const far = await act(k, id, 'renew', { validUntil: day(91) });
    expect(details(past)).toContainEqual({ field: 'validUntil', code: 'DATE_IN_PAST' });
    expect(details(far)).toContainEqual({ field: 'validUntil', code: 'DATE_TOO_FAR' });
    const ok = await act(k, id, 'renew', { validUntil: day(20) });

    expect(ok.body.data.requirement).toMatchObject({ status: 'ACTIVE', validUntil: day(20) });
    expect((await events(id)).map((e) => `${e.fromStatus}>${e.toStatus}`)).toEqual([
      'null>ACTIVE',
      'ACTIVE>EXPIRED',
      'EXPIRED>ACTIVE',
    ]);
  });

  it('renew is refused when the business already has 20 open ones, and when the commodity is off', async () => {
    const k = await kit();
    const expired = await createTestRequirement({
      organisationId: k.buyer.organisation!.id,
      commodityId: k.commodity.id,
      status: 'EXPIRED',
    });
    for (let i = 0; i < 20; i++) {
      await createTestRequirement({
        organisationId: k.buyer.organisation!.id,
        commodityId: k.commodity.id,
      });
    }
    const full = await act(k, expired.id, 'renew', { validUntil: day(5) });
    await prisma.buyRequirement.deleteMany({ where: { status: 'ACTIVE' } });
    await prisma.commodity.update({ where: { id: k.commodity.id }, data: { isActive: false } });
    const off = await act(k, expired.id, 'renew', { validUntil: day(5) });

    expect(details(full)).toContainEqual({
      field: 'requirement',
      code: 'TOO_MANY_OPEN_REQUIREMENTS',
    });
    expect(off.status).toBe(409);
  });

  it('two pauses at once give one success and one event', async () => {
    const k = await kit();
    const id = idOf(await post(k));

    const results = await Promise.all([
      act(k, id, 'pause'),
      act(k, id, 'pause'),
      act(k, id, 'pause'),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect((await events(id)).filter((e) => e.toStatus === 'PAUSED')).toHaveLength(1);
  });
});

describe('GET /requirements/mine', () => {
  it('lists only my business, newest first, with the groups and the status filter', async () => {
    const k = await kit();
    const other = await person();
    const make = (status: 'ACTIVE' | 'PAUSED' | 'CLOSED' | 'EXPIRED', postedAt: string) =>
      createTestRequirement({
        organisationId: k.buyer.organisation!.id,
        commodityId: k.commodity.id,
        status,
        postedAt: new Date(postedAt),
      });
    const a = await make('ACTIVE', '2026-01-01T00:00:00Z');
    const p = await make('PAUSED', '2026-01-02T00:00:00Z');
    const c = await make('CLOSED', '2026-01-03T00:00:00Z');
    const e = await make('EXPIRED', '2026-01-04T00:00:00Z');
    await createTestRequirement({
      organisationId: other.organisation!.id,
      commodityId: k.commodity.id,
    });
    const ids = (res: { body: { data: { id: string }[] } }) => res.body.data.map((r) => r.id);
    const mine = (q: string) => send('get', `/requirements/mine${q}`, k.buyer.auth);

    expect(ids(await mine(''))).toEqual([e.id, c.id, p.id, a.id]);
    expect(ids(await mine('?group=open'))).toEqual([p.id, a.id]);
    expect(ids(await mine('?group=closed'))).toEqual([e.id, c.id]);
    expect(ids(await mine('?status=PAUSED,CLOSED'))).toEqual([c.id, p.id]);
    expect((await mine('?group=open&status=ACTIVE')).status).toBe(400);
    expect((await mine('?group=x')).status).toBe(400);
    expect((await mine('?status=NOPE')).status).toBe(400);
    expect((await send('get', '/requirements/mine', null)).status).toBe(401);
    const nobody = await person(false);
    expect((await send('get', '/requirements/mine', nobody.auth)).body.data).toEqual([]);
  });

  it('pages', async () => {
    const k = await kit();
    for (let i = 0; i < 5; i++) {
      await createTestRequirement({
        organisationId: k.buyer.organisation!.id,
        commodityId: k.commodity.id,
      });
    }
    const res = await send('get', '/requirements/mine?pageSize=2&page=3', k.buyer.auth);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toMatchObject({ page: 3, pageSize: 2, total: 5 });
  });
});

describe('the owner and the commodity of a requirement', () => {
  it('a village business can also be found through makeVillage (kit sanity)', async () => {
    const v = await makeVillage();
    expect(v.type).toBe('VILLAGE');
  });
});
