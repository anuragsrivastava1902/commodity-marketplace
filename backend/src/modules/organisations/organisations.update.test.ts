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
import { createdOrganisationResponseSchema } from './organisations.schema';

const auth = (userId: string) => `Bearer ${signAccessToken(userId)}`;

const put = (token: string | null, id: string, body: unknown) => {
  const req = request(app).put(`/api/v1/organisations/${id}`);
  return (token ? req.set('Authorization', token) : req).send(body as object);
};

async function makeVillages() {
  const state = await createTestLocation({ name: 'Uttar Pradesh', type: 'STATE' });
  const district = await createTestLocation({
    name: 'Ayodhya',
    type: 'DISTRICT',
    parentId: state.id,
  });
  const block = await createTestLocation({ name: 'Rudauli', type: 'BLOCK', parentId: district.id });
  const amhata = await createTestLocation({ name: 'Amhata', type: 'VILLAGE', parentId: block.id });
  const bari = await createTestLocation({ name: 'Bari', type: 'VILLAGE', parentId: block.id });
  return { state, district, block, amhata, bari };
}

const details = (res: request.Response) => res.body.error.details;
const reload = (id: string) => prisma.organisation.findUniqueOrThrow({ where: { id } });

describe('PUT /api/v1/organisations/:id: who may use it', () => {
  it('gives 401 without a login and for a bad token', async () => {
    const { organisation } = await createTestOrganisation();

    expect((await put(null, organisation.id, { name: 'Hacked' })).status).toBe(401);
    expect((await put('Bearer not-a-token', organisation.id, { name: 'Hacked' })).status).toBe(401);
    expect((await reload(organisation.id)).name).not.toBe('Hacked');
  });

  it('gives 401 to a disabled account', async () => {
    const { organisation } = await createTestOrganisation();
    const disabled = await createTestUser({ isActive: false });

    expect((await put(auth(disabled.id), organisation.id, { name: 'Hacked' })).status).toBe(401);
  });

  it('gives 404 to a person who is not a member, the same as for an unknown id, and changes nothing', async () => {
    const { organisation } = await createTestOrganisation({ name: 'Real Dairy' });
    const stranger = await createTestUser();

    const foreign = await put(auth(stranger.id), organisation.id, { name: 'Hacked' });
    const unknown = await put(auth(stranger.id), '00000000-0000-7000-8000-000000000000', {
      name: 'Hacked',
    });

    expect(foreign.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(foreign.body).toEqual(unknown.body);
    expect((await reload(organisation.id)).name).toBe('Real Dairy');
  });

  it('gives 404 to the owner of ANOTHER business', async () => {
    const one = await createTestOrganisation({ name: 'One Dairy' });
    const two = await createTestOrganisation({ name: 'Two Dairy' });

    const res = await put(auth(one.owner.id), two.organisation.id, { name: 'Taken Over' });

    expect(res.status).toBe(404);
    expect((await reload(two.organisation.id)).name).toBe('Two Dairy');
  });

  it('gives 403 to a member who is not an owner', async () => {
    const { organisation } = await createTestOrganisation({ name: 'Real Dairy' });
    const member = await createTestUser();
    await prisma.organisationMember.create({
      data: { organisationId: organisation.id, userId: member.id, role: 'MEMBER' },
    });

    const res = await put(auth(member.id), organisation.id, { name: 'Hacked' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect((await reload(organisation.id)).name).toBe('Real Dairy');
  });

  it('gives 400 for a bad id', async () => {
    const { owner } = await createTestOrganisation();

    const res = await put(auth(owner.id), 'not-a-uuid', { name: 'Anything' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('PUT /api/v1/organisations/:id: changing fields', () => {
  it('changes the name (trimmed), the type and the phone, and the answer matches the database', async () => {
    const { organisation, owner } = await createTestOrganisation({ businessType: 'FARMER' });

    const res = await put(auth(owner.id), organisation.id, {
      name: '  New Dairy Name ',
      businessType: 'DAIRY',
      phone: '9123456789',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.organisation).toMatchObject({
      id: organisation.id,
      name: 'New Dairy Name',
      businessType: 'DAIRY',
      phone: '9123456789',
      isActive: true,
      myRole: 'OWNER',
    });
    const saved = await reload(organisation.id);
    expect(saved).toMatchObject({
      name: 'New Dairy Name',
      businessType: 'DAIRY',
      phone: '9123456789',
    });
    expect(saved.updatedAt.getTime()).toBeGreaterThan(organisation.updatedAt.getTime());
    expect(createdOrganisationResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('only changes what is sent', async () => {
    const { organisation, owner } = await createTestOrganisation({
      name: 'Keep Name',
      businessType: 'TRADER',
      phone: '9876543210',
    });

    await put(auth(owner.id), organisation.id, { phone: '9111111111' });

    expect(await reload(organisation.id)).toMatchObject({
      name: 'Keep Name',
      businessType: 'TRADER',
      phone: '9111111111',
      isActive: true,
      locationId: organisation.locationId,
    });
  });

  it('switches off and on, and changes nothing else', async () => {
    const { organisation, owner } = await createTestOrganisation({ name: 'Keep Name' });

    const off = await put(auth(owner.id), organisation.id, { isActive: false });
    expect(off.body.data.organisation.isActive).toBe(false);
    expect(await reload(organisation.id)).toMatchObject({ isActive: false, name: 'Keep Name' });

    const on = await put(auth(owner.id), organisation.id, { isActive: true });
    expect(on.body.data.organisation.isActive).toBe(true);
  });

  it('an owner can change a business that is switched off', async () => {
    const { organisation, owner } = await createTestOrganisation({ isActive: false });

    const res = await put(auth(owner.id), organisation.id, { name: 'Renamed While Off' });

    expect(res.status).toBe(200);
    expect(res.body.data.organisation).toMatchObject({
      name: 'Renamed While Off',
      isActive: false,
    });
  });

  it('moves to another village and the answer has the new path', async () => {
    const { amhata, bari } = await makeVillages();
    const { organisation, owner } = await createTestOrganisation({ locationId: amhata.id });

    const res = await put(auth(owner.id), organisation.id, { locationId: bari.id });

    expect(res.status).toBe(200);
    expect(res.body.data.organisation.location).toMatchObject({ id: bari.id, name: 'Bari' });
    expect(res.body.data.organisation.location.path.map((p: { name: string }) => p.name)).toEqual([
      'Uttar Pradesh',
      'Ayodhya',
      'Rudauli',
      'Bari',
    ]);
    expect((await reload(organisation.id)).locationId).toBe(bari.id);
  });

  it('ignores id, dates, myRole, userId and unknown fields (nothing is saved)', async () => {
    const { organisation, owner } = await createTestOrganisation();
    const other = await createTestOrganisation();
    const before = await reload(organisation.id);

    const res = await put(auth(owner.id), organisation.id, {
      name: 'Real Change',
      id: other.organisation.id,
      createdAt: '2000-01-01T00:00:00.000Z',
      myRole: 'MEMBER',
      userId: other.owner.id,
    });

    expect(res.status).toBe(200);
    const after = await reload(organisation.id);
    expect(after).toMatchObject({ id: before.id, name: 'Real Change' });
    expect(after.createdAt).toEqual(before.createdAt);
    expect(res.body.data.organisation.myRole).toBe('OWNER');
    expect(
      await prisma.organisationMember.findMany({ where: { organisationId: organisation.id } }),
    ).toHaveLength(1);
  });

  it.each([
    ['an empty body', {}],
    ['only unknown fields', { id: 'x', myRole: 'MEMBER' }],
  ])('refuses %s with 400 NO_CHANGES', async (_label, body) => {
    const { organisation, owner } = await createTestOrganisation();

    const res = await put(auth(owner.id), organisation.id, body);

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
  });

  it('refuses bad values with codes, and saves nothing', async () => {
    const { organisation, owner } = await createTestOrganisation({ name: 'Keep Name' });
    const token = auth(owner.id);

    expect(details(await put(token, organisation.id, { name: 'A' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(details(await put(token, organisation.id, { name: 'a'.repeat(101) }))).toContainEqual({
      field: 'name',
      code: 'TOO_LONG',
    });
    expect(details(await put(token, organisation.id, { businessType: 'BANK' }))).toContainEqual({
      field: 'businessType',
      code: 'INVALID',
    });
    expect(details(await put(token, organisation.id, { phone: '12345' }))).toContainEqual({
      field: 'phone',
      code: 'PHONE_MUST_BE_10_DIGITS',
    });
    expect(details(await put(token, organisation.id, { phone: '4876543210' }))).toContainEqual({
      field: 'phone',
      code: 'PHONE_MUST_START_5_TO_9',
    });
    expect(details(await put(token, organisation.id, { locationId: 'abc' }))).toContainEqual({
      field: 'locationId',
      code: 'INVALID',
    });
    expect(details(await put(token, organisation.id, { isActive: 'yes' }))).toContainEqual({
      field: 'isActive',
      code: 'INVALID',
    });
    expect((await reload(organisation.id)).name).toBe('Keep Name');
  });
});

describe('PUT /api/v1/organisations/:id: the place rules', () => {
  it('gives 404 for a place that does not exist', async () => {
    const { organisation, owner } = await createTestOrganisation();

    const res = await put(auth(owner.id), organisation.id, {
      locationId: '00000000-0000-7000-8000-000000000000',
    });

    expect(res.status).toBe(404);
    expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_NOT_FOUND' }]);
  });

  it.each(['state', 'district', 'block'] as const)(
    'refuses a %s as the new place',
    async (level) => {
      const places = await makeVillages();
      const { organisation, owner } = await createTestOrganisation({
        locationId: places.amhata.id,
      });

      const res = await put(auth(owner.id), organisation.id, { locationId: places[level].id });

      expect(res.status).toBe(400);
      expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_MUST_BE_VILLAGE' }]);
      expect((await reload(organisation.id)).locationId).toBe(places.amhata.id);
    },
  );

  it('refuses a new village that is switched off', async () => {
    const { amhata, bari } = await makeVillages();
    await prisma.location.update({ where: { id: bari.id }, data: { isActive: false } });
    const { organisation, owner } = await createTestOrganisation({ locationId: amhata.id });

    const res = await put(auth(owner.id), organisation.id, { locationId: bari.id });

    expect(res.status).toBe(400);
    expect(details(res)).toEqual([{ field: 'locationId', code: 'LOCATION_INACTIVE' }]);
  });

  it('allows keeping the SAME place after it was switched off (an old business must stay editable)', async () => {
    const { amhata } = await makeVillages();
    const { organisation, owner } = await createTestOrganisation({ locationId: amhata.id });
    await prisma.location.update({ where: { id: amhata.id }, data: { isActive: false } });

    const sameOnly = await put(auth(owner.id), organisation.id, { locationId: amhata.id });
    const withName = await put(auth(owner.id), organisation.id, {
      locationId: amhata.id,
      name: 'Renamed',
    });
    const nameOnly = await put(auth(owner.id), organisation.id, { name: 'Renamed Again' });

    expect(sameOnly.status).toBe(200);
    expect(withName.status).toBe(200);
    expect(nameOnly.status).toBe(200);
    expect((await reload(organisation.id)).name).toBe('Renamed Again');
  });
});

describe('PUT /api/v1/organisations/:id: names', () => {
  it('keeps its own name, also in another letter case', async () => {
    const { organisation, owner } = await createTestOrganisation({ name: 'Shree Dairy' });

    const same = await put(auth(owner.id), organisation.id, { name: 'Shree Dairy' });
    const caseOnly = await put(auth(owner.id), organisation.id, { name: 'SHREE DAIRY' });

    expect(same.status).toBe(200);
    expect(caseOnly.status).toBe(200);
    expect(caseOnly.body.data.organisation.name).toBe('SHREE DAIRY');
  });

  it('refuses the name of another business at the same place (letter case and spaces ignored)', async () => {
    const { amhata } = await makeVillages();
    await createTestOrganisation({ name: 'Taken Dairy', locationId: amhata.id });
    const { organisation, owner } = await createTestOrganisation({
      name: 'My Dairy',
      locationId: amhata.id,
    });

    for (const name of ['Taken Dairy', 'TAKEN DAIRY', 'taken dairy', '  Taken Dairy  ']) {
      const res = await put(auth(owner.id), organisation.id, { name });
      expect(res.status, name).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect((await reload(organisation.id)).name).toBe('My Dairy');
  });

  it('allows a name that another business has at ANOTHER place', async () => {
    const { amhata, bari } = await makeVillages();
    await createTestOrganisation({ name: 'Same Name', locationId: bari.id });
    const { organisation, owner } = await createTestOrganisation({
      name: 'My Dairy',
      locationId: amhata.id,
    });

    const res = await put(auth(owner.id), organisation.id, { name: 'Same Name' });

    expect(res.status).toBe(200);
  });

  it('moving to a place where the name is taken gives 409, where it is free gives 200', async () => {
    const { amhata, bari, block } = await makeVillages();
    const free = await createTestLocation({ name: 'Free', type: 'VILLAGE', parentId: block.id });
    await createTestOrganisation({ name: 'Shree Dairy', locationId: bari.id });
    const { organisation, owner } = await createTestOrganisation({
      name: 'shree dairy',
      locationId: amhata.id,
    });

    const taken = await put(auth(owner.id), organisation.id, { locationId: bari.id });
    const moved = await put(auth(owner.id), organisation.id, { locationId: free.id });

    expect(taken.status).toBe(409);
    expect(details(taken)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    expect((await reload(organisation.id)).locationId).toBe(free.id);
    expect(moved.status).toBe(200);
  });

  it('moving and renaming together checks the new name at the new place', async () => {
    const { amhata, bari } = await makeVillages();
    await createTestOrganisation({ name: 'Target Name', locationId: bari.id });
    const { organisation, owner } = await createTestOrganisation({
      name: 'Old Name',
      locationId: amhata.id,
    });

    const res = await put(auth(owner.id), organisation.id, {
      locationId: bari.id,
      name: 'target name',
    });

    expect(res.status).toBe(409);
    expect(await reload(organisation.id)).toMatchObject({
      name: 'Old Name',
      locationId: amhata.id,
    });
  });

  it('two renames at the same moment to the same name: one 200, the other 409', async () => {
    const { amhata } = await makeVillages();
    const a = await createTestOrganisation({ name: 'Dairy A', locationId: amhata.id });
    const b = await createTestOrganisation({ name: 'Dairy B', locationId: amhata.id });
    const c = await createTestOrganisation({ name: 'Dairy C', locationId: amhata.id });

    const results = await Promise.all([
      put(auth(a.owner.id), a.organisation.id, { name: 'Race Name' }),
      put(auth(b.owner.id), b.organisation.id, { name: 'RACE NAME' }),
      put(auth(c.owner.id), c.organisation.id, { name: 'race name' }),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(
      await prisma.organisation.count({
        where: { name: { equals: 'race name', mode: 'insensitive' } },
      }),
    ).toBe(1);
  });

  it('a rename and a create with the same name at the same moment: one wins', async () => {
    const { amhata } = await makeVillages();
    const existing = await createTestOrganisation({ name: 'Old Name', locationId: amhata.id });
    const newcomer = await createTestUser();

    const results = await Promise.all([
      put(auth(existing.owner.id), existing.organisation.id, { name: 'Contested Name' }),
      request(app).post('/api/v1/organisations').set('Authorization', auth(newcomer.id)).send({
        name: 'CONTESTED NAME',
        businessType: 'DAIRY',
        phone: '9876543210',
        locationId: amhata.id,
      }),
    ]);

    // The create answers 201 and the rename 200, or the other way round with a 409.
    expect(results.some((r) => r.status === 200 || r.status === 201)).toBe(true);
    expect(results.filter((r) => r.status === 409)).toHaveLength(1);
    expect(
      await prisma.organisation.count({
        where: { name: { equals: 'contested name', mode: 'insensitive' } },
      }),
    ).toBe(1);
  });
});

describe('PUT /api/v1/organisations/:id: documentation', () => {
  it('documents the endpoint with bearer security and the error answers', () => {
    const put = buildOpenApiDocument().paths['/api/v1/organisations/{id}']?.put;

    expect(put?.tags).toContain('Organisations');
    expect(put?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(put?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '404', '409', '429', '500']),
    );
  });
});
