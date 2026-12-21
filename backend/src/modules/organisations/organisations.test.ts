import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import {
  createTestLocation,
  createTestOrganisation,
  createTestUser,
} from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { assertMember, assertOwner } from './organisations.access';
import {
  createdOrganisationResponseSchema,
  myOrganisationResponseSchema,
} from './organisations.schema';

async function loginAs(overrides: Parameters<typeof createTestUser>[0] = {}) {
  const user = await createTestUser(overrides);
  return { user, auth: `Bearer ${signAccessToken(user.id)}` };
}

const post = (auth: string | null, body: unknown) => {
  const req = request(app).post('/api/v1/organisations');
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
};
const getMe = (auth: string | null) => {
  const req = request(app).get('/api/v1/organisations/me');
  return auth ? req.set('Authorization', auth) : req;
};

// State > District > Block > Village. Returns all four.
async function makePlaces(names = { block: 'Rudauli', village: 'Amhata' }) {
  const state = await createTestLocation({
    name: 'Uttar Pradesh',
    nameHi: 'उत्तर प्रदेश',
    type: 'STATE',
  });
  const district = await createTestLocation({
    name: 'Ayodhya',
    type: 'DISTRICT',
    parentId: state.id,
  });
  const block = await createTestLocation({
    name: names.block,
    type: 'BLOCK',
    parentId: district.id,
  });
  const village = await createTestLocation({
    name: names.village,
    type: 'VILLAGE',
    parentId: block.id,
  });
  return { state, district, block, village };
}

const valid = (locationId: string, extra: Record<string, unknown> = {}) => ({
  name: 'Shree Ram Dairy',
  businessType: 'DAIRY',
  phone: '9876543210',
  locationId,
  ...extra,
});

const details = (res: request.Response) => res.body.error.details;

describe('POST /api/v1/organisations: login and creating', () => {
  it('needs a login', async () => {
    const { village } = await makePlaces();

    expect((await post(null, valid(village.id))).status).toBe(401);
    expect((await post('Bearer not-a-token', valid(village.id))).status).toBe(401);
    expect(await prisma.organisation.count()).toBe(0);
  });

  it('refuses a disabled account', async () => {
    const { village } = await makePlaces();
    const { auth } = await loginAs({ isActive: false });

    expect((await post(auth, valid(village.id))).status).toBe(401);
  });

  it('creates the business and makes the person its owner; the answer and the database agree', async () => {
    const { village } = await makePlaces();
    const { user, auth } = await loginAs();

    const res = await post(auth, valid(village.id));

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.organisation).toEqual({
      id: expect.any(String),
      name: 'Shree Ram Dairy',
      businessType: 'DAIRY',
      phone: '9876543210',
      isActive: true,
      myRole: 'OWNER',
      createdAt: expect.any(String),
      location: {
        id: village.id,
        name: 'Amhata',
        nameHi: null,
        type: 'VILLAGE',
        path: [
          { id: expect.any(String), name: 'Uttar Pradesh', nameHi: 'उत्तर प्रदेश', type: 'STATE' },
          { id: expect.any(String), name: 'Ayodhya', nameHi: null, type: 'DISTRICT' },
          { id: expect.any(String), name: 'Rudauli', nameHi: null, type: 'BLOCK' },
          { id: village.id, name: 'Amhata', nameHi: null, type: 'VILLAGE' },
        ],
      },
    });
    const saved = await prisma.organisation.findUniqueOrThrow({
      where: { id: res.body.data.organisation.id },
      include: { members: true },
    });
    expect(saved).toMatchObject({
      name: 'Shree Ram Dairy',
      locationId: village.id,
      isActive: true,
    });
    expect(saved.members).toHaveLength(1);
    expect(saved.members[0]).toMatchObject({ userId: user.id, role: 'OWNER' });
    expect(createdOrganisationResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('trims the name and keeps the Hindi (non-Latin) letters of a name', async () => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();

    const res = await post(auth, valid(village.id, { name: '  श्री राम डेयरी  ' }));

    expect(res.status).toBe(201);
    expect(res.body.data.organisation.name).toBe('श्री राम डेयरी');
  });

  it.each(['FARMER', 'COLLECTION_CENTRE', 'TRADER', 'WHOLESALER', 'DAIRY', 'PROCESSING_COMPANY'])(
    'accepts the business type %s',
    async (businessType) => {
      const { village } = await makePlaces();
      const { auth } = await loginAs();

      const res = await post(auth, valid(village.id, { businessType }));

      expect(res.status).toBe(201);
      expect(res.body.data.organisation.businessType).toBe(businessType);
    },
  );

  it('ignores a role, an owner or an isActive sent in the body', async () => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();
    const other = await createTestUser();

    const res = await post(
      auth,
      valid(village.id, { isActive: false, myRole: 'MEMBER', userId: other.id }),
    );

    expect(res.status).toBe(201);
    expect(res.body.data.organisation).toMatchObject({ isActive: true, myRole: 'OWNER' });
    expect(await prisma.organisationMember.count({ where: { userId: other.id } })).toBe(0);
  });
});

describe('POST /api/v1/organisations: bad values', () => {
  it.each([
    ['missing', {}, 'REQUIRED'],
    ['not text', { name: 5 }, 'REQUIRED'],
    ['empty', { name: '' }, 'TOO_SHORT'],
    ['only spaces', { name: '   ' }, 'TOO_SHORT'],
    ['1 letter', { name: 'A' }, 'TOO_SHORT'],
    ['101 letters', { name: 'a'.repeat(101) }, 'TOO_LONG'],
  ])('refuses a name that is %s', async (_label, partial, code) => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();
    const body: Record<string, unknown> = valid(village.id);
    delete body.name;

    const res = await post(auth, { ...body, ...partial });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(details(res)).toContainEqual({ field: 'name', code });
    expect(await prisma.organisation.count()).toBe(0);
  });

  it.each([
    ['missing', undefined, 'REQUIRED'],
    ['not a type', 'BANK', 'INVALID'],
    ['lower case', 'dairy', 'INVALID'],
    ['a number', 5, 'INVALID'],
  ])('refuses a business type that is %s', async (_label, businessType, code) => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();

    const res = await post(auth, valid(village.id, { businessType }));

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'businessType', code });
  });

  it.each([
    ['missing', undefined, 'REQUIRED'],
    ['9 digits', '987654321', 'PHONE_MUST_BE_10_DIGITS'],
    ['with +91', '+919876543210', 'PHONE_MUST_BE_10_DIGITS'],
    ['letters', 'abcdefghij', 'PHONE_MUST_BE_10_DIGITS'],
    ['starting with 4', '4876543210', 'PHONE_MUST_START_5_TO_9'],
  ])('refuses a phone that is %s', async (_label, phone, code) => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();

    const res = await post(auth, valid(village.id, { phone }));

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'phone', code });
  });

  it.each([
    ['missing', undefined, 'REQUIRED'],
    ['not an id', 'abc', 'INVALID'],
    ['a number', 12, 'INVALID'],
  ])('refuses a place id that is %s', async (_label, locationId, code) => {
    const { auth } = await loginAs();

    const res = await post(auth, valid('x', { locationId }));

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'locationId', code });
  });

  it('lists every problem at once', async () => {
    const { auth } = await loginAs();

    const res = await post(auth, {});

    expect(res.status).toBe(400);
    expect(
      details(res)
        .map((d: { field: string }) => d.field)
        .sort(),
    ).toEqual(['businessType', 'locationId', 'name', 'phone']);
  });
});

describe('POST /api/v1/organisations: the place rules', () => {
  it('gives 404 for a place that does not exist', async () => {
    const { auth } = await loginAs();

    const res = await post(auth, valid('00000000-0000-7000-8000-000000000000'));

    expect(res.status).toBe(404);
    expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_NOT_FOUND' }]);
  });

  it.each(['state', 'district', 'block'] as const)(
    'refuses a %s (only a village is allowed)',
    async (level) => {
      const places = await makePlaces();
      const { auth } = await loginAs();

      const res = await post(auth, valid(places[level].id));

      expect(res.status).toBe(400);
      expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_MUST_BE_VILLAGE' }]);
      expect(await prisma.organisation.count()).toBe(0);
    },
  );

  it('refuses a village that is switched off', async () => {
    const { village } = await makePlaces();
    await prisma.location.update({ where: { id: village.id }, data: { isActive: false } });
    const { auth } = await loginAs();

    const res = await post(auth, valid(village.id));

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_INACTIVE' }]);
  });
});

describe('POST /api/v1/organisations: one business per person and the name', () => {
  it('gives 409 ALREADY_HAS_ORGANISATION to a person who has a business, and keeps the first', async () => {
    const { village } = await makePlaces();
    const { auth } = await loginAs();
    const first = await post(auth, valid(village.id));

    const second = await post(auth, valid(village.id, { name: 'Another Dairy' }));

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('CONFLICT');
    expect(details(second)).toEqual([{ field: 'organisation', code: 'ALREADY_HAS_ORGANISATION' }]);
    expect(await prisma.organisation.count()).toBe(1);
    expect((await getMe(auth)).body.data.organisation.id).toBe(first.body.data.organisation.id);
  });

  it('gives 409 NAME_TAKEN for the same name at the same place (letter case and spaces ignored)', async () => {
    const { village } = await makePlaces();
    await post((await loginAs()).auth, valid(village.id));

    for (const name of [
      'Shree Ram Dairy',
      'SHREE RAM DAIRY',
      'shree ram dairy',
      '  Shree Ram Dairy  ',
    ]) {
      const res = await post((await loginAs()).auth, valid(village.id, { name }));
      expect(res.status, name).toBe(409);
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect(await prisma.organisation.count()).toBe(1);
  });

  it('allows the same name at another place', async () => {
    const one = await makePlaces();
    const two = await createTestLocation({ name: 'Bari', type: 'VILLAGE', parentId: one.block.id });
    await post((await loginAs()).auth, valid(one.village.id));

    const res = await post((await loginAs()).auth, valid(two.id));

    expect(res.status).toBe(201);
  });

  it('counts an organisation that is switched off for the name too', async () => {
    const { village } = await makePlaces();
    await createTestOrganisation({ name: 'Old Dairy', locationId: village.id, isActive: false });

    const res = await post((await loginAs()).auth, valid(village.id, { name: 'old dairy' }));

    expect(res.status).toBe(409);
  });

  it('two creates at the same moment by the same person: one 201, one 409, one business', async () => {
    const { village, block } = await makePlaces();
    const other = await createTestLocation({ name: 'Bari', type: 'VILLAGE', parentId: block.id });
    const { auth } = await loginAs();

    const results = await Promise.all([
      post(auth, valid(village.id, { name: 'First Dairy' })),
      post(auth, valid(other.id, { name: 'Second Dairy' })),
      post(auth, valid(village.id, { name: 'Third Dairy' })),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(details(res)).toEqual([{ field: 'organisation', code: 'ALREADY_HAS_ORGANISATION' }]);
    }
    expect(await prisma.organisation.count()).toBe(1);
    expect(await prisma.organisationMember.count()).toBe(1);
  });

  it('two people create the same name at the same place at the same moment: one 201, others 409 NAME_TAKEN', async () => {
    const { village } = await makePlaces();
    const people = await Promise.all([loginAs(), loginAs(), loginAs(), loginAs()]);

    const results = await Promise.all(
      people.map((p, i) =>
        post(p.auth, valid(village.id, { name: i % 2 ? 'RACE DAIRY' : 'Race Dairy' })),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409, 409]);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect(await prisma.organisation.count()).toBe(1);
    // The people who lost have no member row and no business.
    expect(await prisma.organisationMember.count()).toBe(1);
  });
});

describe('GET /api/v1/organisations/me', () => {
  it('needs a login', async () => {
    expect((await getMe(null)).status).toBe(401);
    expect((await getMe('Bearer not-a-token')).status).toBe(401);
  });

  it('gives organisation: null (still 200) to a person with no business', async () => {
    const { auth } = await loginAs();

    const res = await getMe(auth);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { organisation: null } });
    expect(myOrganisationResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('gives my business with my role and the path, and not the business of somebody else', async () => {
    const { village } = await makePlaces();
    const mine = await createTestOrganisation({ name: 'My Dairy', locationId: village.id });
    await createTestOrganisation({ name: 'Their Dairy', locationId: village.id });

    const res = await getMe(`Bearer ${signAccessToken(mine.owner.id)}`);

    expect(res.status).toBe(200);
    expect(res.body.data.organisation).toMatchObject({
      id: mine.organisation.id,
      name: 'My Dairy',
      myRole: 'OWNER',
      location: { id: village.id, type: 'VILLAGE' },
    });
    expect(res.body.data.organisation.location.path).toHaveLength(4);
    expect(myOrganisationResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('shows a business that is switched off, with isActive false', async () => {
    const { organisation, owner } = await createTestOrganisation({ isActive: false });

    const res = await getMe(`Bearer ${signAccessToken(owner.id)}`);

    expect(res.body.data.organisation).toMatchObject({ id: organisation.id, isActive: false });
  });

  it('has only the fields of the mapper (no ids of members, no dates other than createdAt)', async () => {
    const { owner } = await createTestOrganisation();

    const res = await getMe(`Bearer ${signAccessToken(owner.id)}`);

    expect(Object.keys(res.body.data.organisation).sort()).toEqual(
      ['businessType', 'createdAt', 'id', 'isActive', 'location', 'myRole', 'name', 'phone'].sort(),
    );
    expect(Object.keys(res.body.data.organisation.location).sort()).toEqual(
      ['id', 'name', 'nameHi', 'path', 'type'].sort(),
    );
  });

  it('the path comes from one database query', async () => {
    const { owner } = await createTestOrganisation();
    const queries: string[] = [];
    const original = prisma.$queryRaw.bind(prisma);
    const spy = prisma as unknown as { $queryRaw: unknown };
    spy.$queryRaw = (...args: Parameters<typeof original>) => {
      queries.push('query');
      return original(...args);
    };
    try {
      await getMe(`Bearer ${signAccessToken(owner.id)}`);
    } finally {
      spy.$queryRaw = original;
    }

    expect(queries).toHaveLength(1);
  });
});

describe('access helpers', () => {
  it('assertMember gives the membership to a member', async () => {
    const { organisation, owner } = await createTestOrganisation();

    const membership = await assertMember(owner.id, organisation.id);

    expect(membership).toMatchObject({
      userId: owner.id,
      organisationId: organisation.id,
      role: 'OWNER',
    });
  });

  it('assertMember gives 404 to a person who is not a member, and for an unknown business (the same answer)', async () => {
    const { organisation } = await createTestOrganisation();
    const stranger = await createTestUser();

    const notMember = await assertMember(stranger.id, organisation.id).catch((e) => e);
    const unknown = await assertMember(stranger.id, '00000000-0000-7000-8000-000000000000').catch(
      (e) => e,
    );

    expect(notMember).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    expect(unknown).toMatchObject({ status: 404, code: 'NOT_FOUND', message: notMember.message });
  });

  it('assertMember does not accept the business of another person', async () => {
    const one = await createTestOrganisation();
    const two = await createTestOrganisation();

    await expect(assertMember(one.owner.id, two.organisation.id)).rejects.toMatchObject({
      status: 404,
    });
  });

  it('assertOwner accepts an owner, gives 403 to a member who is not an owner, and 404 to a stranger', async () => {
    const { organisation, owner } = await createTestOrganisation();
    const member = await createTestUser();
    await prisma.organisationMember.create({
      data: { organisationId: organisation.id, userId: member.id, role: 'MEMBER' },
    });
    const stranger = await createTestUser();

    await expect(assertOwner(owner.id, organisation.id)).resolves.toMatchObject({ role: 'OWNER' });
    await expect(assertOwner(member.id, organisation.id)).rejects.toMatchObject({ status: 403 });
    await expect(assertOwner(stranger.id, organisation.id)).rejects.toMatchObject({ status: 404 });
  });
});

describe('organisations documentation', () => {
  it('documents both endpoints with bearer security and the error answers', () => {
    const paths = buildOpenApiDocument().paths;
    const create = paths['/api/v1/organisations']?.post;
    const me = paths['/api/v1/organisations/me']?.get;

    expect(create?.tags).toContain('Organisations');
    expect(create?.security).toEqual([{ bearerAuth: [] }]);
    expect(me?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(create?.responses ?? {})).toEqual(
      expect.arrayContaining(['201', '400', '401', '404', '409', '429', '500']),
    );
    expect(Object.keys(me?.responses ?? {})).toEqual(expect.arrayContaining(['200', '401']));
  });
});
