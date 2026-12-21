import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestLocation, createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { createdLocationResponseSchema } from './locations.schema';

async function token(role: 'USER' | 'ADMIN' = 'ADMIN') {
  const user = await createTestUser({ systemRole: role });
  return `Bearer ${signAccessToken(user.id)}`;
}

const post = (auth: string | null, body: unknown) => {
  const req = request(app).post('/api/v1/locations');
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
};
const put = (auth: string | null, id: string, body: unknown) => {
  const req = request(app).put(`/api/v1/locations/${id}`);
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
};

async function tree() {
  const state = await createTestLocation({ name: 'Uttar Pradesh', type: 'STATE' });
  const district = await createTestLocation({
    name: 'Ayodhya',
    type: 'DISTRICT',
    parentId: state.id,
  });
  const block = await createTestLocation({ name: 'Rudauli', type: 'BLOCK', parentId: district.id });
  return { state, district, block };
}

const details = (res: request.Response) => res.body.error.details;

describe('POST /api/v1/locations: who may use it', () => {
  it('gives 401 without a token, 403 to a normal user, and 401 to a disabled admin', async () => {
    const user = await createTestUser({ systemRole: 'ADMIN', isActive: false });

    expect((await post(null, { name: 'Bihar', type: 'STATE' })).status).toBe(401);
    const forbidden = await post(await token('USER'), { name: 'Bihar', type: 'STATE' });
    expect(forbidden.status).toBe(403);
    expect(
      (await post(`Bearer ${signAccessToken(user.id)}`, { name: 'Bihar', type: 'STATE' })).status,
    ).toBe(401);
    expect(await prisma.location.count()).toBe(0);
  });

  it('checks the login before the body (a bad body without a token is 401)', async () => {
    expect((await post(null, {})).status).toBe(401);
  });
});

describe('POST /api/v1/locations: creating', () => {
  it('creates a place at every level; the answer and the database agree', async () => {
    const admin = await token();

    const state = await post(admin, { name: 'Uttar Pradesh', nameHi: 'उत्तर प्रदेश', type: 'STATE' });
    const district = await post(admin, {
      name: 'Ayodhya',
      type: 'DISTRICT',
      parentId: state.body.data.location.id,
    });
    const block = await post(admin, {
      name: 'Rudauli',
      type: 'BLOCK',
      parentId: district.body.data.location.id,
    });
    const village = await post(admin, {
      name: 'Amhata',
      type: 'VILLAGE',
      parentId: block.body.data.location.id,
    });

    for (const res of [state, district, block, village]) expect(res.status).toBe(201);
    expect(state.body.data.location).toEqual({
      id: expect.any(String),
      name: 'Uttar Pradesh',
      nameHi: 'उत्तर प्रदेश',
      type: 'STATE',
      parentId: null,
      isActive: true,
    });
    const saved = await prisma.location.findUniqueOrThrow({
      where: { id: village.body.data.location.id },
    });
    expect(saved).toMatchObject({
      name: 'Amhata',
      type: 'VILLAGE',
      parentId: block.body.data.location.id,
      isActive: true,
      code: null,
    });
    expect(saved.createdAt).toBeInstanceOf(Date);
    expect(createdLocationResponseSchema.safeParse(village.body).error?.issues ?? []).toEqual([]);
  });

  it('trims the name, and turns an empty Hindi name or null into no Hindi name', async () => {
    const admin = await token();

    const a = await post(admin, { name: '  Bihar  ', nameHi: '', type: 'STATE' });
    const b = await post(admin, { name: 'Goa', nameHi: null, type: 'STATE' });
    const c = await post(admin, { name: 'Assam', nameHi: '   ', type: 'STATE' });

    expect(a.body.data.location).toMatchObject({ name: 'Bihar', nameHi: null });
    expect(b.body.data.location.nameHi).toBeNull();
    expect(c.body.data.location.nameHi).toBeNull();
  });

  it.each([
    ['missing', {}, 'REQUIRED'],
    ['not text', { name: 5 }, 'REQUIRED'],
    ['empty', { name: '' }, 'TOO_SHORT'],
    ['only spaces', { name: '   ' }, 'TOO_SHORT'],
    ['1 letter', { name: 'A' }, 'TOO_SHORT'],
    ['101 letters', { name: 'a'.repeat(101) }, 'TOO_LONG'],
  ])('refuses a name that is %s with a code', async (_label, partial, code) => {
    const res = await post(await token(), { type: 'STATE', ...partial });

    expect(res.status).toBe(400);
    expect(details(res)).toContainEqual({ field: 'name', code });
    expect(await prisma.location.count()).toBe(0);
  });

  it('refuses a missing or unknown type, a bad parentId and a Hindi name that is too long', async () => {
    const admin = await token();

    expect(details(await post(admin, { name: 'Bihar' }))).toContainEqual({
      field: 'type',
      code: 'INVALID',
    });
    expect(details(await post(admin, { name: 'Bihar', type: 'COUNTRY' }))).toContainEqual({
      field: 'type',
      code: 'INVALID',
    });
    expect(
      details(await post(admin, { name: 'Bihar', type: 'DISTRICT', parentId: 'abc' })),
    ).toContainEqual({ field: 'parentId', code: 'INVALID' });
    expect(
      details(await post(admin, { name: 'Bihar', type: 'STATE', nameHi: 'अ'.repeat(101) })),
    ).toContainEqual({ field: 'nameHi', code: 'TOO_LONG' });
  });
});

describe('POST /api/v1/locations: the parent rules', () => {
  it('a state with a parent gives PARENT_NOT_ALLOWED', async () => {
    const { district } = await tree();

    const res = await post(await token(), {
      name: 'Nowhere',
      type: 'STATE',
      parentId: district.id,
    });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'parentId', code: 'PARENT_NOT_ALLOWED' }]);
  });

  it.each(['DISTRICT', 'BLOCK', 'VILLAGE'])(
    'a %s with no parent gives PARENT_REQUIRED',
    async (type) => {
      const res = await post(await token(), { name: 'Nowhere', type });

      expect(res.status).toBe(400);
      expect(details(res)).toEqual([{ field: 'parentId', code: 'PARENT_REQUIRED' }]);
    },
  );

  it.each([
    ['a district under a district', 'DISTRICT', 'district'],
    ['a block under a state', 'BLOCK', 'state'],
    ['a village under a district', 'VILLAGE', 'district'],
    ['a village under a village', 'VILLAGE', 'village'],
    ['a district under a block', 'DISTRICT', 'block'],
  ])('%s gives PARENT_WRONG_TYPE', async (_label, type, parentKind) => {
    const t = await tree();
    const village = await createTestLocation({
      name: 'Amhata',
      type: 'VILLAGE',
      parentId: t.block.id,
    });
    const parents = { state: t.state, district: t.district, block: t.block, village };

    const res = await post(await token(), {
      name: 'Wrong',
      type,
      parentId: parents[parentKind as keyof typeof parents].id,
    });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'parentId', code: 'PARENT_WRONG_TYPE' }]);
    expect(await prisma.location.count({ where: { name: 'Wrong' } })).toBe(0);
  });

  it('an unknown parent gives 404', async () => {
    const res = await post(await token(), {
      name: 'Lost',
      type: 'DISTRICT',
      parentId: '00000000-0000-7000-8000-000000000000',
    });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('a parent that is switched off gives PARENT_INACTIVE', async () => {
    const { district } = await tree();
    await prisma.location.update({ where: { id: district.id }, data: { isActive: false } });

    const res = await post(await token(), {
      name: 'New Block',
      type: 'BLOCK',
      parentId: district.id,
    });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'parentId', code: 'PARENT_INACTIVE' }]);
  });
});

describe('POST /api/v1/locations: duplicate names', () => {
  it('the same name under the same parent gives 409 NAME_TAKEN (also other letter case and spaces)', async () => {
    const { district } = await tree();
    const admin = await token();

    for (const name of ['Rudauli', 'RUDAULI', 'rudauli', '  Rudauli  ']) {
      const res = await post(admin, { name, type: 'BLOCK', parentId: district.id });
      expect(res.status, name).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect(await prisma.location.count({ where: { type: 'BLOCK' } })).toBe(1);
  });

  it('the same name under another parent is fine', async () => {
    const { state, district } = await tree();
    const other = await createTestLocation({ name: 'Gonda', type: 'DISTRICT', parentId: state.id });
    await createTestLocation({ name: 'Palpur', type: 'BLOCK', parentId: district.id });

    const res = await post(await token(), { name: 'Palpur', type: 'BLOCK', parentId: other.id });

    expect(res.status).toBe(201);
  });

  it('two STATES with the same name give 409 (the database cannot stop this, the service does)', async () => {
    const admin = await token();
    expect((await post(admin, { name: 'Bihar', type: 'STATE' })).status).toBe(201);

    const res = await post(admin, { name: 'BIHAR', type: 'STATE' });

    expect(res.status).toBe(409);
    expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    expect(await prisma.location.count({ where: { type: 'STATE' } })).toBe(1);
  });

  it('two creates at the same time with the same name: one 201, one 409, never two rows', async () => {
    const admin = await token();
    const { district } = await tree();

    const states = await Promise.all(
      Array.from({ length: 5 }, () => post(admin, { name: 'Race State', type: 'STATE' })),
    );
    const blocks = await Promise.all([
      post(admin, { name: 'Race Block', type: 'BLOCK', parentId: district.id }),
      post(admin, { name: 'race block', type: 'BLOCK', parentId: district.id }),
    ]);

    expect(states.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    expect(blocks.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(
      await prisma.location.count({
        where: { name: { equals: 'Race State', mode: 'insensitive' } },
      }),
    ).toBe(1);
    expect(
      await prisma.location.count({
        where: { name: { equals: 'Race Block', mode: 'insensitive' } },
      }),
    ).toBe(1);
  });
});

describe('PUT /api/v1/locations/:id', () => {
  it('gives 401, 403, and 401 for a disabled admin, and changes nothing', async () => {
    const { block } = await tree();
    const disabled = await createTestUser({ systemRole: 'ADMIN', isActive: false });

    expect((await put(null, block.id, { name: 'Hacked' })).status).toBe(401);
    expect((await put(await token('USER'), block.id, { name: 'Hacked' })).status).toBe(403);
    expect(
      (await put(`Bearer ${signAccessToken(disabled.id)}`, block.id, { name: 'Hacked' })).status,
    ).toBe(401);
    expect((await prisma.location.findUniqueOrThrow({ where: { id: block.id } })).name).toBe(
      'Rudauli',
    );
  });

  it('renames, adds and removes the Hindi name', async () => {
    const { block } = await tree();
    const admin = await token();

    const renamed = await put(admin, block.id, { name: '  Rudauli Block ' });
    const withHindi = await put(admin, block.id, { nameHi: 'रुदौली' });
    const removed = await put(admin, block.id, { nameHi: null });
    await put(admin, block.id, { nameHi: 'रुदौली' });
    const emptied = await put(admin, block.id, { nameHi: '' });

    expect(renamed.status).toBe(200);
    expect(renamed.body.data.location.name).toBe('Rudauli Block');
    expect(withHindi.body.data.location).toMatchObject({ name: 'Rudauli Block', nameHi: 'रुदौली' });
    expect(removed.body.data.location.nameHi).toBeNull();
    expect(emptied.body.data.location.nameHi).toBeNull();
    const saved = await prisma.location.findUniqueOrThrow({ where: { id: block.id } });
    expect(saved).toMatchObject({ name: 'Rudauli Block', nameHi: null });
    expect(saved.updatedAt.getTime()).toBeGreaterThan(block.updatedAt.getTime());
  });

  it('switches a place off and on', async () => {
    const { block } = await tree();
    const admin = await token();

    const off = await put(admin, block.id, { isActive: false });
    const on = await put(admin, block.id, { isActive: true });

    expect(off.body.data.location.isActive).toBe(false);
    expect(on.body.data.location.isActive).toBe(true);
  });

  it('keeps the own name (also in other letter case), but refuses the name of a sibling', async () => {
    const { district, block } = await tree();
    await createTestLocation({ name: 'Tarun', type: 'BLOCK', parentId: district.id });
    const admin = await token();

    const same = await put(admin, block.id, { name: 'Rudauli' });
    const caseOnly = await put(admin, block.id, { name: 'RUDAULI' });
    const taken = await put(admin, block.id, { name: 'tarun' });

    expect(same.status).toBe(200);
    expect(caseOnly.status).toBe(200);
    expect(caseOnly.body.data.location.name).toBe('RUDAULI');
    expect(taken.status).toBe(409);
    expect(details(taken)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
  });

  it('refuses the name of another state when renaming a state', async () => {
    const { state } = await tree();
    await createTestLocation({ name: 'Bihar', type: 'STATE' });

    const res = await put(await token(), state.id, { name: 'bihar' });

    expect(res.status).toBe(409);
  });

  it('ignores type, parentId, code, id and createdAt (nothing is saved)', async () => {
    const { state, district, block } = await tree();
    const before = await prisma.location.findUniqueOrThrow({ where: { id: block.id } });

    const res = await put(await token(), block.id, {
      name: 'Rudauli New',
      type: 'STATE',
      parentId: state.id,
      code: '77',
      id: district.id,
      createdAt: '2000-01-01T00:00:00.000Z',
    });

    expect(res.status).toBe(200);
    const after = await prisma.location.findUniqueOrThrow({ where: { id: block.id } });
    expect(after).toMatchObject({
      id: before.id,
      type: 'BLOCK',
      parentId: district.id,
      code: null,
      name: 'Rudauli New',
    });
    expect(after.createdAt).toEqual(before.createdAt);
  });

  it.each([
    ['an empty body', {}],
    ['only unknown fields', { type: 'STATE', parentId: null }],
  ])('refuses %s with 400 NO_CHANGES', async (_label, body) => {
    const { block } = await tree();

    const res = await put(await token(), block.id, body);

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
  });

  it('refuses bad values with codes', async () => {
    const { block } = await tree();
    const admin = await token();

    expect(details(await put(admin, block.id, { name: 'A' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(details(await put(admin, block.id, { name: 'a'.repeat(101) }))).toContainEqual({
      field: 'name',
      code: 'TOO_LONG',
    });
    expect(details(await put(admin, block.id, { isActive: 'yes' }))).toContainEqual({
      field: 'isActive',
      code: 'INVALID',
    });
    expect(details(await put(admin, block.id, { nameHi: 'अ'.repeat(101) }))).toContainEqual({
      field: 'nameHi',
      code: 'TOO_LONG',
    });
  });

  it('gives 404 for an unknown id and 400 for a bad id', async () => {
    const admin = await token();

    expect(
      (await put(admin, '00000000-0000-7000-8000-000000000000', { name: 'Nobody' })).status,
    ).toBe(404);
    expect((await put(admin, 'not-a-uuid', { name: 'Nobody' })).status).toBe(400);
  });

  it('switching a place off does not change its children', async () => {
    const { district, block } = await tree();
    const village = await createTestLocation({
      name: 'Amhata',
      type: 'VILLAGE',
      parentId: block.id,
    });

    await put(await token(), district.id, { isActive: false });

    const children = await prisma.location.findMany({
      where: { id: { in: [block.id, village.id] } },
    });
    expect(children.every((c) => c.isActive)).toBe(true);
  });

  it('a place that was switched off is hidden from a normal user (S3)', async () => {
    const { district, block } = await tree();
    await put(await token(), block.id, { isActive: false });

    const res = await request(app)
      .get(`/api/v1/locations?parentId=${district.id}`)
      .set('Authorization', await token('USER'));

    expect(res.body.data).toEqual([]);
  });

  it('can be renamed while switched off, and still has no clash with an off sibling', async () => {
    const { district, block } = await tree();
    await prisma.location.update({ where: { id: block.id }, data: { isActive: false } });
    await createTestLocation({
      name: 'Other',
      type: 'BLOCK',
      parentId: district.id,
      isActive: false,
    });

    expect((await put(await token(), block.id, { name: 'Renamed' })).status).toBe(200);
    expect((await put(await token(), block.id, { name: 'Other' })).status).toBe(409);
  });
});

describe('locations write documentation', () => {
  it('documents POST and PUT with bearer security and the error answers', () => {
    const paths = buildOpenApiDocument().paths;
    const create = paths['/api/v1/locations']?.post;
    const update = paths['/api/v1/locations/{id}']?.put;

    expect(create?.security).toEqual([{ bearerAuth: [] }]);
    expect(update?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(create?.responses ?? {})).toEqual(
      expect.arrayContaining(['201', '400', '401', '403', '404', '409', '429', '500']),
    );
    expect(Object.keys(update?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404', '409', '429', '500']),
    );
  });
});
