import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestLocation, createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { MAX_CHILDREN } from './locations.repository';
import { locationResponseSchema, locationsListResponseSchema } from './locations.schema';
import { getDescendantIds } from './locations.service';

const names = (res: request.Response) => res.body.data.map((p: { name: string }) => p.name);

async function userToken(role: 'USER' | 'ADMIN' = 'USER') {
  const user = await createTestUser({ systemRole: role });
  return `Bearer ${signAccessToken(user.id)}`;
}

function list(token: string | null, query = '') {
  const req = request(app).get(`/api/v1/locations${query}`);
  return token ? req.set('Authorization', token) : req;
}

function getOne(token: string | null, id: string) {
  const req = request(app).get(`/api/v1/locations/${id}`);
  return token ? req.set('Authorization', token) : req;
}

// Two states. Under "Uttar Pradesh": two districts. Under "Ayodhya": two blocks. Under
// "Rudauli": two villages. "Gonda" (a district of the same state) has a block of its own.
async function makeTree() {
  const up = await createTestLocation({
    name: 'Uttar Pradesh',
    nameHi: 'उत्तर प्रदेश',
    type: 'STATE',
  });
  const bihar = await createTestLocation({ name: 'Bihar', type: 'STATE' });
  const ayodhya = await createTestLocation({ name: 'Ayodhya', type: 'DISTRICT', parentId: up.id });
  const gonda = await createTestLocation({ name: 'Gonda', type: 'DISTRICT', parentId: up.id });
  const rudauli = await createTestLocation({
    name: 'Rudauli',
    type: 'BLOCK',
    parentId: ayodhya.id,
  });
  const tarun = await createTestLocation({ name: 'Tarun', type: 'BLOCK', parentId: ayodhya.id });
  const colonelganj = await createTestLocation({
    name: 'Colonelganj',
    type: 'BLOCK',
    parentId: gonda.id,
  });
  const amhata = await createTestLocation({
    name: 'Amhata',
    type: 'VILLAGE',
    parentId: rudauli.id,
  });
  const bari = await createTestLocation({ name: 'bari', type: 'VILLAGE', parentId: rudauli.id });
  const other = await createTestLocation({
    name: 'Other',
    type: 'VILLAGE',
    parentId: colonelganj.id,
  });
  return { up, bihar, ayodhya, gonda, rudauli, tarun, colonelganj, amhata, bari, other };
}

describe('GET /api/v1/locations', () => {
  it('is public (a visitor needs it for the marketplace filter), but a wrong token is 401', async () => {
    await makeTree();

    expect((await list(null)).status).toBe(200);
    expect((await list('Bearer not-a-token')).status).toBe(401);
  });

  it('shows a visitor no switched-off place, even with includeInactive', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.bari.id }, data: { isActive: false } });

    const res = await request(app).get(
      `/api/v1/locations?parentId=${t.rudauli.id}&includeInactive=true`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data.map((p: { id: string }) => p.id)).not.toContain(t.bari.id);
  });

  it('gives the states when there is no parentId (an empty parentId too)', async () => {
    await makeTree();
    const token = await userToken();

    const none = await list(token);
    const empty = await list(token, '?parentId=');

    expect(none.status).toBe(200);
    expect(none.body.success).toBe(true);
    expect(names(none)).toEqual(['Bihar', 'Uttar Pradesh']);
    expect(names(empty)).toEqual(['Bihar', 'Uttar Pradesh']);
    expect(none.body.meta).toBeUndefined();
    expect(none.body.data[1]).toEqual({
      id: expect.any(String),
      name: 'Uttar Pradesh',
      nameHi: 'उत्तर प्रदेश',
      type: 'STATE',
      parentId: null,
      isActive: true,
    });
  });

  it('gives the children of a place at every level, and an empty list for a village', async () => {
    const t = await makeTree();
    const token = await userToken();

    expect(names(await list(token, `?parentId=${t.up.id}`))).toEqual(['Ayodhya', 'Gonda']);
    expect(names(await list(token, `?parentId=${t.ayodhya.id}`))).toEqual(['Rudauli', 'Tarun']);
    expect(names(await list(token, `?parentId=${t.rudauli.id}`))).toEqual(['Amhata', 'bari']);
    const village = await list(token, `?parentId=${t.amhata.id}`);
    expect(village.status).toBe(200);
    expect(village.body.data).toEqual([]);
  });

  it('sorts by name and ignores letter case', async () => {
    const state = await createTestLocation({ name: 'State', type: 'STATE' });
    for (const name of ['banana', 'Apple', 'cherry', 'Banana2', 'apricot']) {
      await createTestLocation({ name, type: 'DISTRICT', parentId: state.id });
    }

    const res = await list(await userToken(), `?parentId=${state.id}`);

    expect(names(res)).toEqual(['Apple', 'apricot', 'banana', 'Banana2', 'cherry']);
  });

  it('hides places that are switched off, from a normal user and from an admin without the flag', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.tarun.id }, data: { isActive: false } });
    const user = await userToken();
    const admin = await userToken('ADMIN');

    expect(names(await list(user, `?parentId=${t.ayodhya.id}`))).toEqual(['Rudauli']);
    expect(names(await list(admin, `?parentId=${t.ayodhya.id}`))).toEqual(['Rudauli']);
  });

  it('shows them to an admin with includeInactive=true, but not to a normal user', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.tarun.id }, data: { isActive: false } });

    const asAdmin = await list(
      await userToken('ADMIN'),
      `?parentId=${t.ayodhya.id}&includeInactive=true`,
    );
    const asUser = await list(await userToken(), `?parentId=${t.ayodhya.id}&includeInactive=true`);

    expect(names(asAdmin)).toEqual(['Rudauli', 'Tarun']);
    expect(asAdmin.body.data[1].isActive).toBe(false);
    expect(names(asUser)).toEqual(['Rudauli']);
  });

  it('hides a state that is switched off', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.bihar.id }, data: { isActive: false } });

    expect(names(await list(await userToken()))).toEqual(['Uttar Pradesh']);
    expect(names(await list(await userToken('ADMIN'), '?includeInactive=true'))).toEqual([
      'Bihar',
      'Uttar Pradesh',
    ]);
  });

  it.each([
    ['a bad uuid', '?parentId=not-a-uuid'],
    ['a number', '?parentId=123'],
    ['a bad includeInactive', '?includeInactive=yes'],
    ['two parentIds', '?parentId=a&parentId=b'],
  ])('refuses %s with 400', async (_label, query) => {
    const res = await list(await userToken(), query);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('gives 404 (not an empty list) for a parentId that does not exist', async () => {
    const res = await list(await userToken(), '?parentId=00000000-0000-7000-8000-000000000000');

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('never sends more than 1000 places in one answer', async () => {
    const state = await createTestLocation({ name: 'Big State', type: 'STATE' });
    await prisma.location.createMany({
      data: Array.from({ length: MAX_CHILDREN + 5 }, (_, i) => ({
        name: `District ${String(i).padStart(4, '0')}`,
        type: 'DISTRICT' as const,
        parentId: state.id,
      })),
    });

    const res = await list(await userToken(), `?parentId=${state.id}`);

    expect(res.body.data).toHaveLength(MAX_CHILDREN);
    expect(res.body.data[0].name).toBe('District 0000');
  });

  it('has only the fields of the mapper (no code, no dates) and matches the documented shape', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.up.id }, data: { code: '09' } });

    const res = await list(await userToken());

    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['id', 'isActive', 'name', 'nameHi', 'parentId', 'type'].sort(),
    );
    expect(JSON.stringify(res.body)).not.toContain('"code"');
    expect(locationsListResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });
});

describe('GET /api/v1/locations/:id', () => {
  it('is public, but a wrong token is 401', async () => {
    const t = await makeTree();

    expect((await getOne(null, t.up.id)).status).toBe(200);
    expect((await getOne('Bearer not-a-token', t.up.id)).status).toBe(401);
  });

  it('gives the full path for a village, a district and a state', async () => {
    const t = await makeTree();
    const token = await userToken();

    const village = await getOne(token, t.amhata.id);
    const district = await getOne(token, t.ayodhya.id);
    const state = await getOne(token, t.up.id);

    expect(village.status).toBe(200);
    expect(village.body.data.location).toMatchObject({
      id: t.amhata.id,
      name: 'Amhata',
      type: 'VILLAGE',
      parentId: t.rudauli.id,
    });
    expect(village.body.data.path.map((p: { name: string }) => p.name)).toEqual([
      'Uttar Pradesh',
      'Ayodhya',
      'Rudauli',
      'Amhata',
    ]);
    expect(village.body.data.path.map((p: { type: string }) => p.type)).toEqual([
      'STATE',
      'DISTRICT',
      'BLOCK',
      'VILLAGE',
    ]);
    expect(village.body.data.path[0]).toEqual({
      id: t.up.id,
      name: 'Uttar Pradesh',
      nameHi: 'उत्तर प्रदेश',
      type: 'STATE',
    });
    expect(district.body.data.path.map((p: { name: string }) => p.name)).toEqual([
      'Uttar Pradesh',
      'Ayodhya',
    ]);
    // The path of a state has only the state itself.
    expect(state.body.data.path).toEqual([
      { id: t.up.id, name: 'Uttar Pradesh', nameHi: 'उत्तर प्रदेश', type: 'STATE' },
    ]);
    expect(locationResponseSchema.safeParse(village.body).error?.issues ?? []).toEqual([]);
  });

  it('can still read a place that is switched off (old data must show its name)', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.amhata.id }, data: { isActive: false } });

    const res = await getOne(await userToken(), t.amhata.id);

    expect(res.status).toBe(200);
    expect(res.body.data.location.isActive).toBe(false);
    expect(res.body.data.path).toHaveLength(4);
  });

  it('gives 400 for a bad id and 404 for an unknown id', async () => {
    const token = await userToken();

    const bad = await getOne(token, 'not-a-uuid');
    const unknown = await getOne(token, '00000000-0000-7000-8000-000000000000');

    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });

  it('does not send the code', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.up.id }, data: { code: '09' } });

    const res = await getOne(await userToken(), t.up.id);

    expect(JSON.stringify(res.body)).not.toContain('"code"');
  });
});

describe('getDescendantIds', () => {
  it('gives every level under a state, and not the state itself', async () => {
    const t = await makeTree();

    const ids = await getDescendantIds(t.up.id);

    expect(new Set(ids)).toEqual(
      new Set([
        t.ayodhya.id,
        t.gonda.id,
        t.rudauli.id,
        t.tarun.id,
        t.colonelganj.id,
        t.amhata.id,
        t.bari.id,
        t.other.id,
      ]),
    );
    expect(ids).not.toContain(t.up.id);
    expect(ids).toHaveLength(8);
  });

  it('gives only the right branch', async () => {
    const t = await makeTree();

    const ids = await getDescendantIds(t.ayodhya.id);

    expect(new Set(ids)).toEqual(new Set([t.rudauli.id, t.tarun.id, t.amhata.id, t.bari.id]));
    expect(ids).not.toContain(t.other.id);
  });

  it('gives an empty list for a village and for an unknown id', async () => {
    const t = await makeTree();

    expect(await getDescendantIds(t.amhata.id)).toEqual([]);
    expect(await getDescendantIds('00000000-0000-7000-8000-000000000000')).toEqual([]);
  });

  it('includes places that are switched off', async () => {
    const t = await makeTree();
    await prisma.location.update({ where: { id: t.tarun.id }, data: { isActive: false } });

    expect(await getDescendantIds(t.ayodhya.id)).toContain(t.tarun.id);
  });

  it('uses ONE database query (not a loop)', async () => {
    const t = await makeTree();
    const queries: string[] = [];
    const original = prisma.$queryRaw.bind(prisma);
    const spy = prisma as unknown as { $queryRaw: unknown };
    spy.$queryRaw = (...args: Parameters<typeof original>) => {
      queries.push('query');
      return original(...args);
    };
    try {
      await getDescendantIds(t.up.id);
    } finally {
      spy.$queryRaw = original;
    }

    expect(queries).toHaveLength(1);
  });
});

describe('locations documentation', () => {
  it('documents both endpoints with bearer security', () => {
    const paths = buildOpenApiDocument().paths;
    const list = paths['/api/v1/locations']?.get;
    const one = paths['/api/v1/locations/{id}']?.get;

    expect(list?.tags).toContain('Locations');
    // Both are public (a token is optional).
    expect(list?.security).toEqual([{}, { bearerAuth: [] }]);
    expect(one?.security).toEqual([{}, { bearerAuth: [] }]);
    expect(Object.keys(list?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '404', '429', '500']),
    );
    const params = (list?.parameters ?? []) as { name: string }[];
    expect(params.map((p) => p.name).sort()).toEqual(['includeInactive', 'parentId']);
  });
});
