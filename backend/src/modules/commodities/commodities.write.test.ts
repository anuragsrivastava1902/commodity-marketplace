import request from 'supertest';
import { describe, expect, it } from 'vitest';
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
import { commodityResponseSchema, unitResponseSchema } from './commodities.schema';

async function token(role: 'USER' | 'ADMIN' = 'ADMIN') {
  const user = await createTestUser({ systemRole: role });
  return `Bearer ${signAccessToken(user.id)}`;
}

const send = (method: 'post' | 'put', url: string, auth: string | null, body: unknown) => {
  const req = request(app)[method](`/api/v1${url}`);
  return (auth ? req.set('Authorization', auth) : req).send(body as object);
};
const details = (res: request.Response) => res.body.error.details;
const NO_ID = '00000000-0000-7000-8000-000000000000';

describe('units: who may write', () => {
  it('gives 401 without a login and 403 to a normal user, and saves nothing', async () => {
    const unit = await createTestUnit({ name: 'Litre', symbol: 'L' });
    const user = await token('USER');

    expect((await send('post', '/units', null, { name: 'Bag', symbol: 'bag' })).status).toBe(401);
    expect((await send('post', '/units', user, { name: 'Bag', symbol: 'bag' })).status).toBe(403);
    expect((await send('put', `/units/${unit.id}`, null, { name: 'X' })).status).toBe(401);
    const forbidden = await send('put', `/units/${unit.id}`, user, { name: 'Hacked' });
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
    expect(await prisma.unit.count()).toBe(1);
    expect((await prisma.unit.findUniqueOrThrow({ where: { id: unit.id } })).name).toBe('Litre');
  });
});

describe('POST /units', () => {
  it('adds a unit (name trimmed, Hindi name kept) and answers 201 in the documented shape', async () => {
    const res = await send('post', '/units', await token(), {
      name: '  Bag ',
      nameHi: 'बोरी',
      symbol: ' bag ',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.unit).toEqual({
      id: expect.any(String),
      name: 'Bag',
      nameHi: 'बोरी',
      symbol: 'bag',
      isActive: true,
    });
    expect(unitResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
    expect(await prisma.unit.count()).toBe(1);
  });

  it('refuses bad values with codes', async () => {
    const auth = await token();

    expect(details(await send('post', '/units', auth, {}))).toEqual(
      expect.arrayContaining([
        { field: 'name', code: 'REQUIRED' },
        { field: 'symbol', code: 'REQUIRED' },
      ]),
    );
    expect(details(await send('post', '/units', auth, { name: 'A', symbol: 'a' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(
      details(await send('post', '/units', auth, { name: 'Bag', symbol: 'x'.repeat(11) })),
    ).toContainEqual({ field: 'symbol', code: 'TOO_LONG' });
    expect(await prisma.unit.count()).toBe(0);
  });

  it('gives 409 NAME_TAKEN for the same name in any letter case, and SYMBOL_TAKEN for the same symbol', async () => {
    await createTestUnit({ name: 'Litre', symbol: 'L' });
    const auth = await token();

    for (const name of ['Litre', 'LITRE', ' litre ']) {
      const res = await send('post', '/units', auth, { name, symbol: 'zz' });
      expect(res.status, name).toBe(409);
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    const symbol = await send('post', '/units', auth, { name: 'Other', symbol: 'l' });
    expect(symbol.status).toBe(409);
    expect(details(symbol)).toEqual([{ field: 'symbol', code: 'SYMBOL_TAKEN' }]);
    expect(await prisma.unit.count()).toBe(1);
  });

  it('two admins adding the same name at the same moment: one 201, the rest 409', async () => {
    const auth = await token();

    const results = await Promise.all(
      ['Sack', 'SACK', 'sack'].map((name, i) =>
        send('post', '/units', auth, { name, symbol: `s${i}` }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.unit.count()).toBe(1);
  });
});

describe('PUT /units/:id', () => {
  it('changes each field alone and the answer matches the database', async () => {
    const unit = await createTestUnit({ name: 'Litre', symbol: 'L' });
    const auth = await token();

    const name = await send('put', `/units/${unit.id}`, auth, { name: ' Liter ' });
    const hindi = await send('put', `/units/${unit.id}`, auth, { nameHi: 'लीटर' });
    const symbol = await send('put', `/units/${unit.id}`, auth, { symbol: 'l' });
    const off = await send('put', `/units/${unit.id}`, auth, { isActive: false });

    expect(name.body.data.unit.name).toBe('Liter');
    expect(hindi.body.data.unit.nameHi).toBe('लीटर');
    expect(symbol.body.data.unit.symbol).toBe('l');
    expect(off.body.data.unit.isActive).toBe(false);
    expect(await prisma.unit.findUniqueOrThrow({ where: { id: unit.id } })).toMatchObject({
      name: 'Liter',
      nameHi: 'लीटर',
      symbol: 'l',
      isActive: false,
    });
  });

  it('removes the Hindi name with null or an empty text', async () => {
    const unit = await createTestUnit({ nameHi: 'x' });
    const auth = await token();

    expect(
      (await send('put', `/units/${unit.id}`, auth, { nameHi: null })).body.data.unit.nameHi,
    ).toBeNull();
    await prisma.unit.update({ where: { id: unit.id }, data: { nameHi: 'y' } });
    expect(
      (await send('put', `/units/${unit.id}`, auth, { nameHi: '' })).body.data.unit.nameHi,
    ).toBeNull();
  });

  it('keeps its own name and symbol, also in another letter case', async () => {
    const unit = await createTestUnit({ name: 'Litre', symbol: 'L' });
    const auth = await token();

    expect(
      (await send('put', `/units/${unit.id}`, auth, { name: 'LITRE', symbol: 'l' })).status,
    ).toBe(200);
  });

  it('gives 409 for another unit name or symbol', async () => {
    await createTestUnit({ name: 'Litre', symbol: 'L' });
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
    const auth = await token();

    const name = await send('put', `/units/${kg.id}`, auth, { name: 'litre' });
    const symbol = await send('put', `/units/${kg.id}`, auth, { symbol: 'l' });

    expect(details(name)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    expect(details(symbol)).toEqual([{ field: 'symbol', code: 'SYMBOL_TAKEN' }]);
  });

  it('gives 409 UNIT_IN_USE when an active commodity uses the unit, and allows it when only an off commodity does', async () => {
    const unit = await createTestUnit();
    const commodity = await createTestCommodity({ unitId: unit.id });
    const auth = await token();

    const refused = await send('put', `/units/${unit.id}`, auth, { isActive: false });
    await prisma.commodity.update({ where: { id: commodity.id }, data: { isActive: false } });
    const allowed = await send('put', `/units/${unit.id}`, auth, { isActive: false });

    expect(refused.status).toBe(409);
    expect(details(refused)).toEqual([{ field: 'isActive', code: 'UNIT_IN_USE' }]);
    expect(allowed.status).toBe(200);
  });

  it('gives 400 NO_CHANGES for an empty body or only unknown fields, 400 for a bad id, 404 for an unknown id', async () => {
    const unit = await createTestUnit();
    const auth = await token();

    expect(details(await send('put', `/units/${unit.id}`, auth, {}))).toEqual([
      { field: 'body', code: 'NO_CHANGES' },
    ]);
    expect(
      details(await send('put', `/units/${unit.id}`, auth, { id: 'x', createdAt: 'y' })),
    ).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
    expect((await send('put', '/units/not-a-uuid', auth, { name: 'Anything' })).status).toBe(400);
    expect((await send('put', `/units/${NO_ID}`, auth, { name: 'Anything' })).status).toBe(404);
  });
});

describe('POST /commodities', () => {
  it('adds a commodity with its unit, answers 201 in the documented shape, with no attributes yet', async () => {
    const unit = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });

    const res = await send('post', '/commodities', await token(), {
      code: 'JAGGERY',
      name: ' Jaggery ',
      nameHi: 'गुड़',
      unitId: unit.id,
    });

    expect(res.status).toBe(201);
    expect(res.body.data.commodity).toMatchObject({
      code: 'JAGGERY',
      name: 'Jaggery',
      nameHi: 'गुड़',
      isActive: true,
      attributes: [],
      unit: { id: unit.id, symbol: 'kg' },
    });
    expect(commodityResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('refuses bad values with codes', async () => {
    const unit = await createTestUnit();
    const auth = await token();
    const ok = { code: 'OK_CODE', name: 'Fine Name', unitId: unit.id };

    expect(details(await send('post', '/commodities', auth, {}))).toEqual(
      expect.arrayContaining([
        { field: 'code', code: 'REQUIRED' },
        { field: 'name', code: 'REQUIRED' },
        { field: 'unitId', code: 'REQUIRED' },
      ]),
    );
    for (const code of ['milk', 'MILK DAIRY', 'MILK-1', 'ÀB']) {
      expect(
        details(await send('post', '/commodities', auth, { ...ok, code })),
        code,
      ).toContainEqual({
        field: 'code',
        code: 'INVALID',
      });
    }
    expect(details(await send('post', '/commodities', auth, { ...ok, code: 'A' }))).toContainEqual({
      field: 'code',
      code: 'TOO_SHORT',
    });
    expect(
      details(await send('post', '/commodities', auth, { ...ok, code: 'A'.repeat(31) })),
    ).toContainEqual({ field: 'code', code: 'TOO_LONG' });
    expect(
      details(await send('post', '/commodities', auth, { ...ok, unitId: 'abc' })),
    ).toContainEqual({ field: 'unitId', code: 'INVALID' });
    expect(await prisma.commodity.count()).toBe(0);
  });

  it('gives 404 UNIT_NOT_FOUND for an unknown unit and 400 UNIT_INACTIVE for a switched-off unit', async () => {
    const off = await createTestUnit({ isActive: false });
    const auth = await token();

    const unknown = await send('post', '/commodities', auth, {
      code: 'AAA',
      name: 'Aaa',
      unitId: NO_ID,
    });
    const inactive = await send('post', '/commodities', auth, {
      code: 'AAA',
      name: 'Aaa',
      unitId: off.id,
    });

    expect(unknown.status).toBe(404);
    expect(details(unknown)).toEqual([{ field: 'unitId', code: 'UNIT_NOT_FOUND' }]);
    expect(inactive.status).toBe(400);
    expect(details(inactive)).toEqual([{ field: 'unitId', code: 'UNIT_INACTIVE' }]);
    expect(await prisma.commodity.count()).toBe(0);
  });

  it('gives 409 CODE_TAKEN for the same code and NAME_TAKEN for the same name in any letter case', async () => {
    const unit = await createTestUnit();
    await createTestCommodity({ code: 'MILK', name: 'Milk', unitId: unit.id });
    const auth = await token();

    const code = await send('post', '/commodities', auth, {
      code: 'MILK',
      name: 'Other',
      unitId: unit.id,
    });
    expect(details(code)).toEqual([{ field: 'code', code: 'CODE_TAKEN' }]);
    for (const name of ['Milk', 'MILK', ' milk ']) {
      const res = await send('post', '/commodities', auth, {
        code: 'OTHER',
        name,
        unitId: unit.id,
      });
      expect(res.status, name).toBe(409);
      expect(details(res)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
    }
    expect(await prisma.commodity.count()).toBe(1);
  });

  it('two admins adding the same name at the same moment: one 201, the rest 409', async () => {
    const unit = await createTestUnit();
    const auth = await token();

    const results = await Promise.all(
      ['Ghee', 'GHEE', 'ghee'].map((name, i) =>
        send('post', '/commodities', auth, { code: `GHEE_${i}`, name, unitId: unit.id }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.commodity.count()).toBe(1);
  });

  it('two admins adding the same code at the same moment: one 201, the rest 409', async () => {
    const unit = await createTestUnit();
    const auth = await token();

    const results = await Promise.all(
      ['One', 'Two', 'Three'].map((name) =>
        send('post', '/commodities', auth, { code: 'SAME', name, unitId: unit.id }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
  });

  it('gives 401 without a login and 403 to a normal user', async () => {
    const unit = await createTestUnit();
    const body = { code: 'AAA', name: 'Aaa', unitId: unit.id };

    expect((await send('post', '/commodities', null, body)).status).toBe(401);
    expect((await send('post', '/commodities', await token('USER'), body)).status).toBe(403);
    expect(await prisma.commodity.count()).toBe(0);
  });
});

describe('PUT /commodities/:id', () => {
  it('changes each field alone, and the answer has the unit and ALL attributes', async () => {
    const litre = await createTestUnit({ name: 'Litre', symbol: 'L' });
    const kg = await createTestUnit({ name: 'Kilogram', symbol: 'kg' });
    const c = await createTestCommodity({ code: 'MILK', name: 'Milk', unitId: litre.id });
    await createTestAttribute({ commodityId: c.id, key: 'on', name: 'On' });
    await createTestAttribute({ commodityId: c.id, key: 'off', name: 'Off', isActive: false });
    const auth = await token();

    const name = await send('put', `/commodities/${c.id}`, auth, { name: ' Fresh Milk ' });
    const hindi = await send('put', `/commodities/${c.id}`, auth, { nameHi: 'दूध' });
    const unit = await send('put', `/commodities/${c.id}`, auth, { unitId: kg.id });
    const off = await send('put', `/commodities/${c.id}`, auth, { isActive: false });

    expect(name.body.data.commodity.name).toBe('Fresh Milk');
    expect(hindi.body.data.commodity.nameHi).toBe('दूध');
    expect(unit.body.data.commodity.unit.symbol).toBe('kg');
    expect(off.body.data.commodity.isActive).toBe(false);
    expect(off.body.data.commodity.attributes).toHaveLength(2);
    expect(await prisma.commodity.findUniqueOrThrow({ where: { id: c.id } })).toMatchObject({
      code: 'MILK',
      name: 'Fresh Milk',
      unitId: kg.id,
      isActive: false,
    });
  });

  it('ignores the code (and other unknown fields) and never changes it', async () => {
    const c = await createTestCommodity({ code: 'MILK' });
    const auth = await token();

    const only = await send('put', `/commodities/${c.id}`, auth, { code: 'CHANGED' });
    const withName = await send('put', `/commodities/${c.id}`, auth, {
      code: 'CHANGED',
      name: 'New Name',
      id: NO_ID,
    });

    expect(details(only)).toEqual([{ field: 'body', code: 'NO_CHANGES' }]);
    expect(withName.status).toBe(200);
    expect(withName.body.data.commodity.code).toBe('MILK');
    expect((await prisma.commodity.findUniqueOrThrow({ where: { id: c.id } })).id).toBe(c.id);
  });

  it('keeps its own name in another letter case, and gives 409 for another commodity name', async () => {
    await createTestCommodity({ name: 'Wheat', code: 'WHEAT' });
    const rice = await createTestCommodity({ name: 'Rice', code: 'RICE' });
    const auth = await token();

    expect((await send('put', `/commodities/${rice.id}`, auth, { name: 'RICE' })).status).toBe(200);
    const taken = await send('put', `/commodities/${rice.id}`, auth, { name: 'wheat' });
    expect(taken.status).toBe(409);
    expect(details(taken)).toEqual([{ field: 'name', code: 'NAME_TAKEN' }]);
  });

  it('refuses an unknown or switched-off NEW unit, but keeping the same switched-off unit is fine', async () => {
    const unit = await createTestUnit();
    const c = await createTestCommodity({ unitId: unit.id });
    const off = await createTestUnit({ isActive: false });
    const auth = await token();

    const unknown = await send('put', `/commodities/${c.id}`, auth, { unitId: NO_ID });
    const inactive = await send('put', `/commodities/${c.id}`, auth, { unitId: off.id });
    await prisma.unit.update({ where: { id: unit.id }, data: { isActive: false } });
    const same = await send('put', `/commodities/${c.id}`, auth, {
      unitId: unit.id,
      name: 'Renamed',
    });

    expect(details(unknown)).toEqual([{ field: 'unitId', code: 'UNIT_NOT_FOUND' }]);
    expect(details(inactive)).toEqual([{ field: 'unitId', code: 'UNIT_INACTIVE' }]);
    expect(same.status).toBe(200);
  });

  it('gives 400 for bad values, a bad id and 404 for an unknown id; 401 and 403 for the wrong people', async () => {
    const c = await createTestCommodity();
    const auth = await token();

    expect(details(await send('put', `/commodities/${c.id}`, auth, { name: 'A' }))).toContainEqual({
      field: 'name',
      code: 'TOO_SHORT',
    });
    expect(
      details(await send('put', `/commodities/${c.id}`, auth, { isActive: 'yes' })),
    ).toContainEqual({ field: 'isActive', code: 'INVALID' });
    expect(
      details(await send('put', `/commodities/${c.id}`, auth, { unitId: 'abc' })),
    ).toContainEqual({ field: 'unitId', code: 'INVALID' });
    expect((await send('put', '/commodities/not-a-uuid', auth, { name: 'Anything' })).status).toBe(
      400,
    );
    expect((await send('put', `/commodities/${NO_ID}`, auth, { name: 'Anything' })).status).toBe(
      404,
    );
    expect((await send('put', `/commodities/${c.id}`, null, { name: 'Anything' })).status).toBe(
      401,
    );
    expect(
      (await send('put', `/commodities/${c.id}`, await token('USER'), { name: 'Hacked' })).status,
    ).toBe(403);
  });

  it('two renames to the same name at the same moment: one 200, the rest 409', async () => {
    const a = await createTestCommodity();
    const b = await createTestCommodity();
    const c = await createTestCommodity();
    const auth = await token();

    const results = await Promise.all(
      [a, b, c].map((x, i) =>
        send('put', `/commodities/${x.id}`, auth, { name: ['Race', 'RACE', 'race'][i] }),
      ),
    );

    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
  });
});

describe('a unit cannot be switched off while a commodity is being given it', () => {
  it('never ends with an active commodity on a switched-off unit (10 tries)', async () => {
    const auth = await token();
    for (let i = 0; i < 10; i += 1) {
      const unit = await createTestUnit();

      await Promise.all([
        send('post', '/commodities', auth, {
          code: `RACE_${i}`,
          name: `Race ${i}`,
          unitId: unit.id,
        }),
        send('put', `/units/${unit.id}`, auth, { isActive: false }),
      ]);

      const bad = await prisma.commodity.count({
        where: { unitId: unit.id, isActive: true, unit: { isActive: false } },
      });
      expect(bad, `try ${i}`).toBe(0);
    }
  });
});

describe('Swagger for writing units and commodities', () => {
  it('documents the four write endpoints with bearer security and the error answers', () => {
    const paths = buildOpenApiDocument().paths;
    const expected = ['200', '400', '401', '403', '404', '409', '429', '500'];

    for (const [url, method] of [
      ['/api/v1/units', 'post'],
      ['/api/v1/units/{id}', 'put'],
      ['/api/v1/commodities', 'post'],
      ['/api/v1/commodities/{id}', 'put'],
    ] as const) {
      const op = paths[url]?.[method];
      expect(op?.security, `${method} ${url}`).toEqual([{ bearerAuth: [] }]);
      expect(Object.keys(op?.responses ?? {}), `${method} ${url}`).toEqual(
        expect.arrayContaining(expected.filter((c) => c !== (method === 'post' ? '200' : '201'))),
      );
    }
  });
});
