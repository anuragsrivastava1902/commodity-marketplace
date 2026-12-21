import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import {
  createTestAttribute,
  createTestCommodity,
  createTestUser,
} from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { attributeResponseSchema } from './commodities.schema';

async function token(role: 'USER' | 'ADMIN' = 'ADMIN') {
  const user = await createTestUser({ systemRole: role });
  return `Bearer ${signAccessToken(user.id)}`;
}

const send = (method: 'post' | 'put', url: string, auth: string | null, body: unknown) => {
  const req = request(app)[method](`/api/v1${url}`);
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
};
const add = (cid: string, auth: string | null, body: unknown) =>
  send('post', `/commodities/${cid}/attributes`, auth, body);
const change = (cid: string, aid: string, auth: string | null, body: unknown) =>
  send('put', `/commodities/${cid}/attributes/${aid}`, auth, body);
const details = (res: request.Response) => res.body.error.details;
const NO_ID = '00000000-0000-7000-8000-000000000000';

const number = { key: 'fat_percent', name: 'Fat %', type: 'NUMBER' };
const two = [
  { value: 'a', label: 'A' },
  { value: 'b', label: 'B' },
];
const choice = { key: 'grade', name: 'Grade', type: 'CHOICE', options: two };

describe('attributes: who may write', () => {
  it('gives 401 without a login and 403 to a normal user, and saves nothing', async () => {
    const c = await createTestCommodity();
    const a = await createTestAttribute({ commodityId: c.id, name: 'Keep' });
    const user = await token('USER');

    expect((await add(c.id, null, number)).status).toBe(401);
    expect((await add(c.id, user, number)).status).toBe(403);
    expect((await change(c.id, a.id, null, { name: 'X' })).status).toBe(401);
    expect((await change(c.id, a.id, user, { name: 'Hacked' })).status).toBe(403);
    expect(await prisma.commodityAttribute.count()).toBe(1);
    expect((await prisma.commodityAttribute.findUniqueOrThrow({ where: { id: a.id } })).name).toBe(
      'Keep',
    );
  });
});

describe('POST /commodities/:id/attributes', () => {
  it('adds a NUMBER attribute with exact decimals, answers 201 in the documented shape', async () => {
    const c = await createTestCommodity();

    const res = await add(c.id, await token(), {
      ...number,
      nameHi: 'वसा %',
      unitLabel: ' % ',
      isRequired: true,
      min: 0.5,
      max: 15,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.attribute).toMatchObject({
      key: 'fat_percent',
      name: 'Fat %',
      nameHi: 'वसा %',
      type: 'NUMBER',
      unitLabel: '%',
      isRequired: true,
      min: 0.5,
      max: 15,
      options: null,
      isActive: true,
    });
    expect(attributeResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
    const saved = await prisma.commodityAttribute.findUniqueOrThrow({
      where: { id: res.body.data.attribute.id },
    });
    expect(saved.min?.toString()).toBe('0.5');
  });

  it('adds a CHOICE attribute and keeps its options (empty Hindi label left out)', async () => {
    const c = await createTestCommodity();

    const res = await add(c.id, await token(), {
      ...choice,
      options: [
        { value: 'a', label: 'A', labelHi: 'ए' },
        { value: 'b', label: 'B', labelHi: '' },
      ],
    });

    expect(res.status).toBe(201);
    expect(res.body.data.attribute).toMatchObject({
      type: 'CHOICE',
      min: null,
      max: null,
      unitLabel: null,
    });
    expect(res.body.data.attribute.options).toEqual([
      { value: 'a', label: 'A', labelHi: 'ए' },
      { value: 'b', label: 'B' },
    ]);
  });

  it('puts the new attribute at the end when no sortOrder is given, and keeps a given one', async () => {
    const c = await createTestCommodity();
    const auth = await token();

    const first = await add(c.id, auth, { ...number, key: 'one', name: 'One' });
    const second = await add(c.id, auth, { ...number, key: 'two', name: 'Two' });
    const third = await add(c.id, auth, { ...number, key: 'three', name: 'Three', sortOrder: 50 });

    expect([first, second, third].map((r) => r.body.data.attribute.sortOrder)).toEqual([1, 2, 50]);
  });

  it('allows adding to a switched-off commodity', async () => {
    const c = await createTestCommodity({ isActive: false });

    expect((await add(c.id, await token(), number)).status).toBe(201);
  });

  it('gives 404 for an unknown commodity and 400 for a bad commodity id', async () => {
    const auth = await token();

    expect((await add(NO_ID, auth, number)).status).toBe(404);
    expect((await add('not-a-uuid', auth, number)).status).toBe(400);
  });

  it('refuses missing and bad basic values with codes', async () => {
    const c = await createTestCommodity();
    const auth = await token();

    expect(details(await add(c.id, auth, {}))).toEqual(
      expect.arrayContaining([
        { field: 'key', code: 'REQUIRED' },
        { field: 'name', code: 'REQUIRED' },
        { field: 'type', code: 'REQUIRED' },
      ]),
    );
    for (const key of ['Fat', 'fat percent', '1fat', 'fat-percent']) {
      expect(details(await add(c.id, auth, { ...number, key })), key).toContainEqual({
        field: 'key',
        code: 'INVALID',
      });
    }
    expect(details(await add(c.id, auth, { ...number, key: 'f' }))).toContainEqual({
      field: 'key',
      code: 'TOO_SHORT',
    });
    expect(details(await add(c.id, auth, { ...number, type: 'TEXT' }))).toContainEqual({
      field: 'type',
      code: 'INVALID',
    });
    expect(details(await add(c.id, auth, { ...number, name: 'A' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(details(await add(c.id, auth, { ...number, isRequired: 'yes' }))).toContainEqual({
      field: 'isRequired',
      code: 'INVALID',
    });
    expect(details(await add(c.id, auth, { ...number, unitLabel: 'x'.repeat(21) }))).toContainEqual(
      { field: 'unitLabel', code: 'TOO_LONG' },
    );
    expect(details(await add(c.id, auth, { ...number, sortOrder: -1 }))).toContainEqual({
      field: 'sortOrder',
      code: 'INVALID',
    });
    expect(await prisma.commodityAttribute.count()).toBe(0);
  });

  it('NUMBER rules: min above max, too many decimals, not a number, and options not allowed', async () => {
    const c = await createTestCommodity();
    const auth = await token();

    expect(details(await add(c.id, auth, { ...number, min: 5, max: 1 }))).toContainEqual({
      field: 'min',
      code: 'MIN_ABOVE_MAX',
    });
    expect(
      (await add(c.id, auth, { ...number, key: 'same', name: 'Same', min: 5, max: 5 })).status,
    ).toBe(201);
    expect(details(await add(c.id, auth, { ...number, min: 0.00001 }))).toContainEqual({
      field: 'min',
      code: 'TOO_MANY_DECIMALS',
    });
    expect(details(await add(c.id, auth, { ...number, max: 'ten' }))).toContainEqual({
      field: 'max',
      code: 'INVALID',
    });
    expect(details(await add(c.id, auth, { ...number, max: 1e12 }))).toContainEqual({
      field: 'max',
      code: 'INVALID',
    });
    expect(details(await add(c.id, auth, { ...number, options: two }))).toContainEqual({
      field: 'options',
      code: 'OPTIONS_NOT_ALLOWED',
    });
  });

  it('CHOICE rules: needs options, at least 2, unique values, no range, no unit label', async () => {
    const c = await createTestCommodity();
    const auth = await token();
    const base = { key: 'grade', name: 'Grade', type: 'CHOICE' };

    expect(details(await add(c.id, auth, base))).toContainEqual({
      field: 'options',
      code: 'REQUIRED',
    });
    expect(details(await add(c.id, auth, { ...base, options: [two[0]] }))).toContainEqual({
      field: 'options',
      code: 'OPTIONS_TOO_FEW',
    });
    expect(details(await add(c.id, auth, { ...base, options: [] }))).toContainEqual({
      field: 'options',
      code: 'OPTIONS_TOO_FEW',
    });
    expect(
      details(
        await add(c.id, auth, {
          ...base,
          options: [
            { value: 'a', label: 'A' },
            { value: 'a', label: 'Other' },
          ],
        }),
      ),
    ).toContainEqual({ field: 'options.1.value', code: 'OPTION_VALUE_TAKEN' });
    expect(
      details(await add(c.id, auth, { ...base, options: [{ value: 'A', label: 'A' }, two[1]] })),
    ).toContainEqual({ field: 'options.0.value', code: 'INVALID' });
    expect(
      details(await add(c.id, auth, { ...base, options: [{ value: 'a' }, two[1]] })),
    ).toContainEqual({ field: 'options.0.label', code: 'REQUIRED' });
    const withRange = details(await add(c.id, auth, { ...choice, min: 1, max: 2, unitLabel: '%' }));
    expect(withRange).toEqual(
      expect.arrayContaining([
        { field: 'min', code: 'RANGE_NOT_ALLOWED' },
        { field: 'max', code: 'RANGE_NOT_ALLOWED' },
        { field: 'unitLabel', code: 'UNIT_LABEL_NOT_ALLOWED' },
      ]),
    );
    expect(await prisma.commodityAttribute.count()).toBe(0);
  });

  it('gives 409 KEY_TAKEN and NAME_TAKEN (letter case ignored) inside one commodity, but allows them in another', async () => {
    const one = await createTestCommodity();
    const other = await createTestCommodity();
    await createTestAttribute({ commodityId: one.id, key: 'grade', name: 'Grade' });
    const auth = await token();

    const key = await add(one.id, auth, { ...choice, name: 'Different' });
    expect(key.status).toBe(409);
    expect(details(key)).toEqual([{ field: 'key', code: 'KEY_TAKEN' }]);
    for (const name of ['Grade', 'GRADE', ' grade ']) {
      const res = await add(one.id, auth, { ...choice, key: 'other_key', name });
      expect(res.status, name).toBe(409);
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect((await add(other.id, auth, choice)).status).toBe(201);
  });

  it('many admins adding the same name at the same moment (5 rounds): always exactly one 201, the rest 409', async () => {
    const auth = await token();
    for (let round = 0; round < 5; round += 1) {
      const c = await createTestCommodity();
      const names = ['Race', 'RACE', 'race', 'rAcE', 'Race ', ' RACE', 'raCE', 'RaCe'];

      const results = await Promise.all(
        names.map((name, i) => add(c.id, auth, { ...number, key: `name_${i}`, name })),
      );

      expect(
        results.filter((r) => r.status === 201),
        `round ${round}`,
      ).toHaveLength(1);
      expect(
        results.filter((r) => r.status === 409),
        `round ${round}`,
      ).toHaveLength(names.length - 1);
      expect(await prisma.commodityAttribute.count({ where: { commodityId: c.id } })).toBe(1);
    }
  });

  it('three admins adding the same key at the same moment: one 201, the rest 409', async () => {
    const c = await createTestCommodity();
    const auth = await token();

    const results = await Promise.all(
      ['One', 'Two', 'Three'].map((name) => add(c.id, auth, { ...number, key: 'same_key', name })),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });
});

describe('PUT /commodities/:id/attributes/:attributeId', () => {
  it('changes each field alone and the answer matches the database', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({
      commodityId: c.id,
      key: 'fat',
      name: 'Fat',
      min: 0,
      max: 15,
    });
    const auth = await token();

    const name = await change(c.id, n.id, auth, { name: ' Fat Content ' });
    const hindi = await change(c.id, n.id, auth, { nameHi: 'वसा' });
    const label = await change(c.id, n.id, auth, { unitLabel: '%' });
    const required = await change(c.id, n.id, auth, { isRequired: true });
    const max = await change(c.id, n.id, auth, { max: 20.25 });
    const order = await change(c.id, n.id, auth, { sortOrder: 7 });
    const off = await change(c.id, n.id, auth, { isActive: false });

    expect(name.body.data.attribute.name).toBe('Fat Content');
    expect(hindi.body.data.attribute.nameHi).toBe('वसा');
    expect(label.body.data.attribute.unitLabel).toBe('%');
    expect(required.body.data.attribute.isRequired).toBe(true);
    expect(max.body.data.attribute.max).toBe(20.25);
    expect(order.body.data.attribute.sortOrder).toBe(7);
    expect(off.body.data.attribute.isActive).toBe(false);
    const saved = await prisma.commodityAttribute.findUniqueOrThrow({ where: { id: n.id } });
    expect(saved).toMatchObject({ key: 'fat', name: 'Fat Content', isActive: false });
    expect(saved.max?.toString()).toBe('20.25');
    expect(saved.min?.toString()).toBe('0');
  });

  it('clears the range with null and the Hindi name and unit label with null or an empty text', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({
      commodityId: c.id,
      nameHi: 'x',
      unitLabel: '%',
      min: 1,
      max: 2,
    });
    const auth = await token();

    const res = await change(c.id, n.id, auth, {
      min: null,
      max: null,
      nameHi: '',
      unitLabel: null,
    });

    expect(res.body.data.attribute).toMatchObject({
      min: null,
      max: null,
      nameHi: null,
      unitLabel: null,
    });
  });

  it('replaces the whole options list of a CHOICE', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({ commodityId: c.id, type: 'CHOICE', options: two });
    const auth = await token();

    const res = await change(c.id, n.id, auth, {
      options: [
        { value: 'x', label: 'X' },
        { value: 'y', label: 'Y', labelHi: 'वाई' },
        { value: 'z', label: 'Z' },
      ],
    });

    expect(res.body.data.attribute.options).toEqual([
      { value: 'x', label: 'X' },
      { value: 'y', label: 'Y', labelHi: 'वाई' },
      { value: 'z', label: 'Z' },
    ]);
  });

  it('ignores the key and the type, and never changes them', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({ commodityId: c.id, key: 'fat', type: 'NUMBER' });
    const auth = await token();

    const only = await change(c.id, n.id, auth, { key: 'changed', type: 'CHOICE' });
    const withName = await change(c.id, n.id, auth, {
      key: 'changed',
      type: 'CHOICE',
      name: 'New Name',
    });

    expect(details(only)).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
    expect(withName.status).toBe(200);
    expect(withName.body.data.attribute).toMatchObject({ key: 'fat', type: 'NUMBER' });
  });

  it('applies the type rules with the SAVED type', async () => {
    const c = await createTestCommodity();
    const num = await createTestAttribute({
      commodityId: c.id,
      key: 'n',
      name: 'N',
      min: 0,
      max: 10,
    });
    const cho = await createTestAttribute({
      commodityId: c.id,
      key: 'c',
      name: 'C',
      type: 'CHOICE',
      options: two,
    });
    const auth = await token();

    expect(details(await change(c.id, num.id, auth, { options: two }))).toContainEqual({
      field: 'options',
      code: 'OPTIONS_NOT_ALLOWED',
    });
    expect(details(await change(c.id, cho.id, auth, { min: 1 }))).toContainEqual({
      field: 'min',
      code: 'RANGE_NOT_ALLOWED',
    });
    expect(details(await change(c.id, cho.id, auth, { unitLabel: '%' }))).toContainEqual({
      field: 'unitLabel',
      code: 'UNIT_LABEL_NOT_ALLOWED',
    });
    expect(details(await change(c.id, cho.id, auth, { options: [two[0]] }))).toContainEqual({
      field: 'options',
      code: 'OPTIONS_TOO_FEW',
    });
    expect((await change(c.id, cho.id, auth, { min: null })).status).toBe(200);
  });

  it('checks the range against the SAVED other end', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({ commodityId: c.id, min: 5, max: 10 });
    const auth = await token();

    expect(details(await change(c.id, n.id, auth, { min: 11 }))).toContainEqual({
      field: 'min',
      code: 'MIN_ABOVE_MAX',
    });
    expect(details(await change(c.id, n.id, auth, { max: 4 }))).toContainEqual({
      field: 'max',
      code: 'MIN_ABOVE_MAX',
    });
    expect(details(await change(c.id, n.id, auth, { min: 9, max: 3 }))).toContainEqual({
      field: 'min',
      code: 'MIN_ABOVE_MAX',
    });
    expect((await change(c.id, n.id, auth, { min: 10 })).status).toBe(200);
    const saved = await prisma.commodityAttribute.findUniqueOrThrow({ where: { id: n.id } });
    expect([saved.min?.toString(), saved.max?.toString()]).toEqual(['10', '10']);
  });

  it('keeps its own name (another letter case) and gives 409 for another attribute name', async () => {
    const c = await createTestCommodity();
    await createTestAttribute({ commodityId: c.id, key: 'a', name: 'Grade' });
    const b = await createTestAttribute({ commodityId: c.id, key: 'b', name: 'Size' });
    const auth = await token();

    expect((await change(c.id, b.id, auth, { name: 'SIZE' })).status).toBe(200);
    const taken = await change(c.id, b.id, auth, { name: 'grade' });
    expect(taken.status).toBe(409);
    expect(details(taken)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
  });

  it('gives 404 for an attribute of ANOTHER commodity, an unknown attribute or an unknown commodity', async () => {
    const one = await createTestCommodity();
    const two_ = await createTestCommodity();
    const a = await createTestAttribute({ commodityId: one.id, name: 'Keep' });
    const auth = await token();

    const across = await change(two_.id, a.id, auth, { name: 'Taken Over' });
    const unknown = await change(one.id, NO_ID, auth, { name: 'Valid Name' });
    const noCommodity = await change(NO_ID, a.id, auth, { name: 'Valid Name' });

    expect([across.status, unknown.status, noCommodity.status]).toEqual([404, 404, 404]);
    expect((await prisma.commodityAttribute.findUniqueOrThrow({ where: { id: a.id } })).name).toBe(
      'Keep',
    );
    expect((await change('not-a-uuid', a.id, auth, { name: 'Valid Name' })).status).toBe(400);
    expect((await change(one.id, 'not-a-uuid', auth, { name: 'Valid Name' })).status).toBe(400);
  });

  it('refuses bad values with codes and NO_CHANGES', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({ commodityId: c.id });
    const auth = await token();

    expect(details(await change(c.id, n.id, auth, {}))).toEqual([
      { field: 'body', code: 'NO_CHANGES' },
    ]);
    expect(details(await change(c.id, n.id, auth, { name: 'A' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(details(await change(c.id, n.id, auth, { isActive: 'yes' }))).toContainEqual({
      field: 'isActive',
      code: 'INVALID',
    });
    expect(details(await change(c.id, n.id, auth, { min: 5, max: 1 }))).toContainEqual({
      field: 'min',
      code: 'MIN_ABOVE_MAX',
    });
    expect(details(await change(c.id, n.id, auth, { max: 0.12345 }))).toContainEqual({
      field: 'max',
      code: 'TOO_MANY_DECIMALS',
    });
  });

  it('many renames to the same name at the same moment (5 rounds): always exactly one 200, the rest 409', async () => {
    const auth = await token();
    for (let round = 0; round < 5; round += 1) {
      const c = await createTestCommodity();
      const names = ['Race', 'RACE', 'race', 'rAcE', 'RaCe', 'raCE'];
      const items = [];
      for (const [i] of names.entries()) {
        items.push(
          await createTestAttribute({ commodityId: c.id, key: `k${i}`, name: `Old ${i}` }),
        );
      }

      const results = await Promise.all(
        items.map((x, i) => change(c.id, x.id, auth, { name: names[i] })),
      );

      expect(
        results.filter((r) => r.status === 200),
        `round ${round}`,
      ).toHaveLength(1);
      expect(
        results.filter((r) => r.status === 409),
        `round ${round}`,
      ).toHaveLength(names.length - 1);
    }
  });

  it('switching an attribute off hides it from a normal user, switching on shows it again', async () => {
    const c = await createTestCommodity();
    const n = await createTestAttribute({ commodityId: c.id });
    const admin = await token();
    const userRow = await createTestUser();
    const user = `Bearer ${signAccessToken(userRow.id)}`;
    const read = async () =>
      (await request(app).get(`/api/v1/commodities/${c.id}`).set('Authorization', user)).body.data
        .commodity.attributes;

    await change(c.id, n.id, admin, { isActive: false });
    expect(await read()).toHaveLength(0);
    await change(c.id, n.id, admin, { isActive: true });
    expect(await read()).toHaveLength(1);
  });
});

describe('Swagger for attributes', () => {
  it('documents both endpoints with bearer security and the error answers', () => {
    const paths = buildOpenApiDocument().paths;

    for (const [url, method, ok] of [
      ['/api/v1/commodities/{id}/attributes', 'post', '201'],
      ['/api/v1/commodities/{id}/attributes/{attributeId}', 'put', '200'],
    ] as const) {
      const op = paths[url]?.[method];
      expect(op?.security, url).toEqual([{ bearerAuth: [] }]);
      expect(Object.keys(op?.responses ?? {}), url).toEqual(
        expect.arrayContaining([ok, '400', '401', '403', '404', '409', '429', '500']),
      );
    }
  });
});
