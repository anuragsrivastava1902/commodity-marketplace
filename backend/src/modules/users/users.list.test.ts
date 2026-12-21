import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { usersListResponseSchema } from './users.schema';

async function makeAdmin() {
  return createTestUser({ name: 'Admin Person', systemRole: 'ADMIN' });
}

function getUsers(token: string | null, query = '') {
  const req = request(app).get(`/api/v1/users${query}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

// Makes users with a known order: the first name is the OLDEST.
async function makeUsers(names: string[]) {
  const start = Date.parse('2026-01-01T00:00:00Z');
  const users = [];
  for (const [index, name] of names.entries()) {
    users.push(await createTestUser({ name, createdAt: new Date(start + index * 60_000) }));
  }
  return users;
}

const names = (res: request.Response) => res.body.data.map((u: { name: string }) => u.name);

describe('GET /api/v1/users: who may use it', () => {
  it('gives 401 without a token', async () => {
    const res = await getUsers(null);

    expect(res.status).toBe(401);
  });

  it('gives 403 to a normal user', async () => {
    const user = await createTestUser();

    const res = await getUsers(signAccessToken(user.id));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(res.body.data).toBeUndefined();
  });

  it('gives 401 to an admin who was disabled', async () => {
    const admin = await makeAdmin();
    await prisma.user.update({ where: { id: admin.id }, data: { isActive: false } });

    const res = await getUsers(signAccessToken(admin.id));

    expect(res.status).toBe(401);
  });

  it('checks the login before the query (a bad query without a token is 401, not 400)', async () => {
    const res = await getUsers(null, '?page=0');

    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/users: the list', () => {
  it('gives the users newest first, with the fields an admin needs', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Oldest', 'Middle', 'Newest']);

    const res = await getUsers(signAccessToken(admin.id));

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(names(res)).toEqual(['Admin Person', 'Newest', 'Middle', 'Oldest']);
    expect(Object.keys(res.body.data[0]).sort()).toEqual([
      'createdAt',
      'id',
      'isActive',
      'name',
      'phone',
      'systemRole',
    ]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 4 });
  });

  it('shows the role and whether the user is active', async () => {
    const admin = await makeAdmin();
    await createTestUser({ name: 'Disabled One', isActive: false });

    const res = await getUsers(signAccessToken(admin.id));

    const disabled = res.body.data.find((u: { name: string }) => u.name === 'Disabled One');
    expect(disabled).toMatchObject({ isActive: false, systemRole: 'USER' });
    expect(res.body.data.find((u: { name: string }) => u.name === 'Admin Person')).toMatchObject({
      isActive: true,
      systemRole: 'ADMIN',
    });
  });

  it('never contains the password hash', async () => {
    const admin = await makeAdmin();
    await createTestUser({
      passwordHash: '$2b$04$secret-hash-secret-hash-secret-hash-secret-hash',
    });

    const res = await getUsers(signAccessToken(admin.id));

    const text = JSON.stringify(res.body);
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('secret-hash');
  });

  it('matches the documented response shape', async () => {
    const admin = await makeAdmin();
    await makeUsers(['A One', 'B Two']);

    const res = await getUsers(signAccessToken(admin.id));

    expect(usersListResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });
});

describe('GET /api/v1/users: pages', () => {
  it('gives the right users and meta for each page, without overlap', async () => {
    const admin = await makeAdmin();
    // The admin is the newest. 5 more users, oldest first: U1 ... U5.
    await makeUsers(['U1', 'U2', 'U3', 'U4', 'U5']);
    await prisma.user.update({
      where: { id: admin.id },
      data: { createdAt: new Date('2026-06-01T00:00:00Z') },
    });
    const token = signAccessToken(admin.id);

    const page1 = await getUsers(token, '?page=1&pageSize=2');
    const page2 = await getUsers(token, '?page=2&pageSize=2');
    const page3 = await getUsers(token, '?page=3&pageSize=2');

    expect(names(page1)).toEqual(['Admin Person', 'U5']);
    expect(names(page2)).toEqual(['U4', 'U3']);
    expect(names(page3)).toEqual(['U2', 'U1']);
    expect(page2.body.meta).toEqual({ page: 2, pageSize: 2, total: 6 });
  });

  it('gives an empty list (not an error) for a page after the last one', async () => {
    const admin = await makeAdmin();

    const res = await getUsers(signAccessToken(admin.id), '?page=5&pageSize=10');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta).toEqual({ page: 5, pageSize: 10, total: 1 });
  });

  it('works with more than one page of users (25 users, pageSize 20)', async () => {
    const admin = await makeAdmin();
    await makeUsers(Array.from({ length: 24 }, (_, i) => `Person ${i + 1}`));
    const token = signAccessToken(admin.id);

    const first = await getUsers(token);
    const second = await getUsers(token, '?page=2');

    expect(first.body.data).toHaveLength(20);
    expect(second.body.data).toHaveLength(5);
    expect(first.body.meta.total).toBe(25);
    const allIds = [...first.body.data, ...second.body.data].map((u: { id: string }) => u.id);
    expect(new Set(allIds).size).toBe(25);
  });

  it.each([
    ['page=0'],
    ['page=-1'],
    ['page=abc'],
    ['page=1.5'],
    ['pageSize=0'],
    ['pageSize=101'],
    ['pageSize=abc'],
    ['search=' + 'a'.repeat(101)],
    ['search=a&search=b'],
  ])('refuses ?%s with 400 and a code', async (query) => {
    const admin = await makeAdmin();

    const res = await getUsers(signAccessToken(admin.id), `?${query}`);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('accepts pageSize 100', async () => {
    const admin = await makeAdmin();

    const res = await getUsers(signAccessToken(admin.id), '?pageSize=100');

    expect(res.status).toBe(200);
    expect(res.body.meta.pageSize).toBe(100);
  });
});

describe('GET /api/v1/users: search by name', () => {
  it('finds part of a name, in any letter case', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh Kumar', 'Suresh Patel', 'Mahesh Rao']);
    const token = signAccessToken(admin.id);

    expect(names(await getUsers(token, '?search=esh'))).toEqual(
      expect.arrayContaining(['Ramesh Kumar', 'Suresh Patel', 'Mahesh Rao']),
    );
    expect(names(await getUsers(token, '?search=RAMESH'))).toEqual(['Ramesh Kumar']);
    expect(names(await getUsers(token, '?search=patel'))).toEqual(['Suresh Patel']);
  });

  it('finds a Hindi name', async () => {
    const admin = await makeAdmin();
    await makeUsers(['रमेश कुमार', 'सुरेश पटेल']);

    const res = await getUsers(signAccessToken(admin.id), `?search=${encodeURIComponent('रमेश')}`);

    expect(names(res)).toEqual(['रमेश कुमार']);
  });

  it('ignores spaces around the text', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh Kumar', 'Suresh Patel']);

    const res = await getUsers(signAccessToken(admin.id), '?search=%20%20ramesh%20%20');

    expect(names(res)).toEqual(['Ramesh Kumar']);
  });

  it('gives an empty list and total 0 when nothing matches', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh Kumar']);

    const res = await getUsers(signAccessToken(admin.id), '?search=zzzz');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(res.body.meta.total).toBe(0);
  });

  it('treats an empty or only-spaces search as no search', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh Kumar']);
    const token = signAccessToken(admin.id);

    expect((await getUsers(token, '?search=')).body.meta.total).toBe(2);
    expect((await getUsers(token, '?search=%20%20')).body.meta.total).toBe(2);
  });

  it('counts the total for the search, not for all users', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh A', 'Ramesh B', 'Ramesh C', 'Suresh']);

    const res = await getUsers(signAccessToken(admin.id), '?search=ramesh&pageSize=2');

    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 2, total: 3 });
  });

  it('does not use % and _ as wildcards', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh', '100% Milk', 'A_B', 'AxB', 'C\\D']);
    const token = signAccessToken(admin.id);

    expect(names(await getUsers(token, '?search=%25'))).toEqual(['100% Milk']);
    expect(names(await getUsers(token, '?search=_'))).toEqual(['A_B']);
    expect(names(await getUsers(token, '?search=A_B'))).toEqual(['A_B']);
    expect(names(await getUsers(token, '?search=%5C'))).toEqual(['C\\D']);
  });

  it('is safe against SQL text in the search', async () => {
    const admin = await makeAdmin();
    await makeUsers(['Ramesh']);

    const res = await getUsers(
      signAccessToken(admin.id),
      `?search=${encodeURIComponent("'; DROP TABLE users; --")}`,
    );

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
    expect(await prisma.user.count()).toBe(2);
  });

  it('searches the name only (not the phone)', async () => {
    const admin = await makeAdmin();
    await createTestUser({ name: 'Ramesh', phone: '9876500001' });

    const res = await getUsers(signAccessToken(admin.id), '?search=98765');

    expect(res.body.data).toEqual([]);
  });
});

describe('GET /api/v1/users: documentation', () => {
  it('is documented with bearer security and the search query', () => {
    const operation = buildOpenApiDocument().paths['/api/v1/users']?.get;

    expect(operation?.tags).toContain('Users');
    expect(operation?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '429', '500']),
    );
    const params = (operation?.parameters ?? []) as { name: string }[];
    expect(params.map((p) => p.name).sort()).toEqual(['page', 'pageSize', 'search']);
  });
});
