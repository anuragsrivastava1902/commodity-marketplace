import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import app from '../../app';
import {
  createTestAttribute,
  createTestCommodity,
  createTestUnit,
  createTestUser,
} from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import {
  commoditiesListResponseSchema,
  commodityResponseSchema,
  unitsListResponseSchema,
} from './commodities.schema';
import { seedCommodities } from './seedCommodities';

const auth = (userId: string) => `Bearer ${signAccessToken(userId)}`;
const get = (url: string, token: string | null) => {
  const req = request(app).get(`/api/v1${url}`);
  return token ? req.set('Authorization', token) : req;
};
const starter = () =>
  seedCommodities(
    JSON.parse(
      readFileSync(path.join(__dirname, '../../../prisma/seed-data/commodities.json'), 'utf8'),
    ),
  );

describe('GET /units', () => {
  it('needs a login', async () => {
    expect((await get('/units', null)).status).toBe(401);
    expect((await get('/units', 'Bearer nope')).status).toBe(401);
  });

  it('gives the units sorted by name (letter case ignored) and matches the documented shape', async () => {
    const user = await createTestUser();
    await createTestUnit({ name: 'quintal', symbol: 'q' });
    await createTestUnit({ name: 'Litre', nameHi: 'लीटर', symbol: 'L' });
    await createTestUnit({ name: 'Dozen', symbol: 'doz' });

    const res = await get('/units', auth(user.id));

    expect(res.status).toBe(200);
    expect(res.body.data.map((u: { name: string }) => u.name)).toEqual([
      'Dozen',
      'Litre',
      'quintal',
    ]);
    expect(res.body.data[1]).toEqual({
      id: expect.any(String),
      name: 'Litre',
      nameHi: 'लीटर',
      symbol: 'L',
      isActive: true,
    });
    expect(unitsListResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('hides a unit that is switched off from a normal user, even with includeInactive', async () => {
    const user = await createTestUser();
    await createTestUnit({ name: 'On', symbol: 'on' });
    await createTestUnit({ name: 'Off', symbol: 'off', isActive: false });

    const plain = await get('/units', auth(user.id));
    const flagged = await get('/units?includeInactive=true', auth(user.id));

    expect(plain.body.data.map((u: { name: string }) => u.name)).toEqual(['On']);
    expect(flagged.body.data.map((u: { name: string }) => u.name)).toEqual(['On']);
  });

  it('shows a unit that is switched off to an admin with includeInactive=true', async () => {
    const admin = await createTestUser({ systemRole: 'ADMIN' });
    await createTestUnit({ name: 'On', symbol: 'on' });
    await createTestUnit({ name: 'Off', symbol: 'off', isActive: false });

    const plain = await get('/units', auth(admin.id));
    const flagged = await get('/units?includeInactive=true', auth(admin.id));

    expect(plain.body.data).toHaveLength(1);
    expect(flagged.body.data.map((u: { name: string }) => u.name)).toEqual(['Off', 'On']);
  });

  it('refuses a bad includeInactive with 400', async () => {
    const user = await createTestUser();

    expect((await get('/units?includeInactive=maybe', auth(user.id))).status).toBe(400);
  });
});

describe('GET /commodities', () => {
  it('is public (a visitor needs it for the marketplace filter), but a wrong token is 401', async () => {
    expect((await get('/commodities', null)).status).toBe(200);
    expect((await get('/commodities', 'Bearer nope')).status).toBe(401);
  });

  it('shows a visitor only the switched-on commodities, even with includeInactive', async () => {
    const off = await createTestCommodity({ name: 'Zzz Off', code: 'ZZZ_OFF', isActive: false });

    const res = await get('/commodities?includeInactive=true', null);

    expect(res.status).toBe(200);
    expect(res.body.data.map((c: { id: string }) => c.id)).not.toContain(off.id);
  });

  it('gives the starter data with the right unit and attributes in the right order', async () => {
    const user = await createTestUser();
    await starter();

    const res = await get('/commodities', auth(user.id));

    expect(res.status).toBe(200);
    expect(res.body.data.map((c: { code: string }) => c.code)).toEqual([
      'GARLIC',
      'MILK',
      'MUSTARD',
      'POTATO',
      'RICE',
      'WHEAT',
    ]);
    const milk = res.body.data.find((c: { code: string }) => c.code === 'MILK');
    expect(milk).toMatchObject({ name: 'Milk', nameHi: 'दूध', isActive: true });
    expect(milk.unit).toMatchObject({ name: 'Litre', symbol: 'L' });
    expect(milk.attributes.map((a: { key: string }) => a.key)).toEqual([
      'milk_type',
      'fat_percent',
      'snf_percent',
      'adulteration_test',
    ]);
    expect(commoditiesListResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('sends min and max as numbers, and options for a CHOICE only', async () => {
    const user = await createTestUser();
    await starter();

    const res = await get('/commodities', auth(user.id));
    const milk = res.body.data.find((c: { code: string }) => c.code === 'MILK');
    const fat = milk.attributes.find((a: { key: string }) => a.key === 'fat_percent');
    const type = milk.attributes.find((a: { key: string }) => a.key === 'milk_type');

    expect(fat).toMatchObject({
      type: 'NUMBER',
      unitLabel: '%',
      min: 0,
      max: 15,
      options: null,
      isRequired: true,
    });
    expect(typeof fat.min).toBe('number');
    expect(type).toMatchObject({ type: 'CHOICE', min: null, max: null });
    expect(type.options).toEqual([
      { value: 'cow', label: 'Cow', labelHi: 'गाय' },
      { value: 'buffalo', label: 'Buffalo', labelHi: 'भैंस' },
      { value: 'mixed', label: 'Mixed', labelHi: 'मिश्रित' },
    ]);
  });

  it('keeps decimals exact when they are sent as numbers', async () => {
    const user = await createTestUser();
    const commodity = await createTestCommodity();
    await createTestAttribute({ commodityId: commodity.id, min: '0.1', max: '99.5' });

    const res = await get('/commodities', auth(user.id));

    expect(res.body.data[0].attributes[0]).toMatchObject({ min: 0.1, max: 99.5 });
  });

  it('orders attributes by sortOrder, then name', async () => {
    const user = await createTestUser();
    const commodity = await createTestCommodity();
    await createTestAttribute({ commodityId: commodity.id, key: 'c', name: 'C', sortOrder: 2 });
    await createTestAttribute({ commodityId: commodity.id, key: 'b', name: 'B', sortOrder: 1 });
    await createTestAttribute({ commodityId: commodity.id, key: 'a', name: 'A', sortOrder: 2 });

    const res = await get('/commodities', auth(user.id));

    expect(res.body.data[0].attributes.map((a: { key: string }) => a.key)).toEqual(['b', 'a', 'c']);
  });

  it('hides a switched-off commodity and a switched-off attribute from a normal user', async () => {
    const user = await createTestUser();
    const on = await createTestCommodity({ name: 'On', code: 'ON' });
    await createTestCommodity({ name: 'Off', code: 'OFF', isActive: false });
    await createTestAttribute({ commodityId: on.id, key: 'shown', name: 'Shown' });
    await createTestAttribute({
      commodityId: on.id,
      key: 'hidden',
      name: 'Hidden',
      isActive: false,
    });

    const res = await get('/commodities?includeInactive=true', auth(user.id));

    expect(res.body.data.map((c: { code: string }) => c.code)).toEqual(['ON']);
    expect(res.body.data[0].attributes.map((a: { key: string }) => a.key)).toEqual(['shown']);
  });

  it('shows everything to an admin with includeInactive=true, and only the active ones without it', async () => {
    const admin = await createTestUser({ systemRole: 'ADMIN' });
    const on = await createTestCommodity({ name: 'On', code: 'ON' });
    await createTestCommodity({ name: 'Off', code: 'OFF', isActive: false });
    await createTestAttribute({ commodityId: on.id, key: 'shown', name: 'Shown' });
    await createTestAttribute({
      commodityId: on.id,
      key: 'hidden',
      name: 'Hidden',
      isActive: false,
    });

    const plain = await get('/commodities', auth(admin.id));
    const flagged = await get('/commodities?includeInactive=true', auth(admin.id));

    expect(plain.body.data.map((c: { code: string }) => c.code)).toEqual(['ON']);
    expect(plain.body.data[0].attributes).toHaveLength(1);
    expect(flagged.body.data.map((c: { code: string }) => c.code)).toEqual(['OFF', 'ON']);
    expect(flagged.body.data[1].attributes).toHaveLength(2);
  });

  it('still shows a commodity whose unit was switched off (the unit comes with it)', async () => {
    const user = await createTestUser();
    const unit = await createTestUnit({ name: 'Old', symbol: 'old', isActive: false });
    await createTestCommodity({ unitId: unit.id });

    const res = await get('/commodities', auth(user.id));

    expect(res.body.data[0].unit).toMatchObject({ name: 'Old', isActive: false });
  });

  it('reads all commodities with ONE commodity query, however many there are', async () => {
    const user = await createTestUser();
    for (let i = 0; i < 12; i += 1) {
      const c = await createTestCommodity();
      await createTestAttribute({ commodityId: c.id });
    }
    const commodities = vi.spyOn(prisma.commodity, 'findMany');
    const attributes = vi.spyOn(prisma.commodityAttribute, 'findMany');
    const units = vi.spyOn(prisma.unit, 'findUnique');

    const res = await get('/commodities', auth(user.id));

    expect(res.body.data).toHaveLength(12);
    expect(commodities).toHaveBeenCalledTimes(1);
    expect(attributes).not.toHaveBeenCalled();
    expect(units).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});

describe('GET /commodities/:id', () => {
  it('needs a login', async () => {
    const c = await createTestCommodity();

    expect((await get(`/commodities/${c.id}`, null)).status).toBe(401);
  });

  it('gives one commodity with its unit and attributes', async () => {
    const user = await createTestUser();
    const c = await createTestCommodity({ name: 'Milk', code: 'MILK' });
    await createTestAttribute({ commodityId: c.id, key: 'fat', name: 'Fat' });

    const res = await get(`/commodities/${c.id}`, auth(user.id));

    expect(res.status).toBe(200);
    expect(res.body.data.commodity).toMatchObject({ id: c.id, code: 'MILK' });
    expect(res.body.data.commodity.attributes).toHaveLength(1);
    expect(commodityResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('gives 400 for a bad id and 404 for an unknown id', async () => {
    const user = await createTestUser();

    expect((await get('/commodities/not-a-uuid', auth(user.id))).status).toBe(400);
    const unknown = await get('/commodities/00000000-0000-7000-8000-000000000000', auth(user.id));
    expect(unknown.status).toBe(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });

  it('gives a normal user 404 for a switched-off commodity (the same body as unknown), an admin can read it', async () => {
    const user = await createTestUser();
    const admin = await createTestUser({ systemRole: 'ADMIN' });
    const off = await createTestCommodity({ isActive: false });
    await createTestAttribute({ commodityId: off.id, key: 'x', name: 'X', isActive: false });

    const asUser = await get(`/commodities/${off.id}`, auth(user.id));
    const unknown = await get('/commodities/00000000-0000-7000-8000-000000000000', auth(user.id));
    const asAdmin = await get(`/commodities/${off.id}`, auth(admin.id));

    expect(asUser.status).toBe(404);
    expect(asUser.body).toEqual(unknown.body);
    expect(asAdmin.status).toBe(200);
    expect(asAdmin.body.data.commodity.attributes).toHaveLength(1);
  });

  it('hides a switched-off attribute from a normal user on an active commodity', async () => {
    const user = await createTestUser();
    const c = await createTestCommodity();
    await createTestAttribute({ commodityId: c.id, key: 'on', name: 'On' });
    await createTestAttribute({ commodityId: c.id, key: 'off', name: 'Off', isActive: false });

    const res = await get(`/commodities/${c.id}`, auth(user.id));

    expect(res.body.data.commodity.attributes.map((a: { key: string }) => a.key)).toEqual(['on']);
  });
});

describe('Swagger for units and commodities', () => {
  it('documents the three endpoints with bearer security and the error answers', () => {
    const paths = buildOpenApiDocument().paths;

    for (const [url, errors] of [
      ['/api/v1/units', ['200', '400', '401', '429', '500']],
      ['/api/v1/commodities', ['200', '400', '401', '429', '500']],
      ['/api/v1/commodities/{id}', ['200', '400', '401', '404', '429', '500']],
    ] as const) {
      const op = paths[url]?.get;
      expect(op?.tags, url).toContain('Commodities');
      // The commodity LIST is public too (a visitor may call it, a token is optional).
      const isPublicList = url === '/api/v1/commodities';
      expect(op?.security, url).toEqual(
        isPublicList ? [{}, { bearerAuth: [] }] : [{ bearerAuth: [] }],
      );
      expect(Object.keys(op?.responses ?? {}), url).toEqual(expect.arrayContaining([...errors]));
    }
  });
});
