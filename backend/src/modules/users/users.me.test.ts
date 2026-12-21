import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { profileResponseSchema } from './users.schema';

const auth = (id: string) => ({ Authorization: `Bearer ${signAccessToken(id)}` });
const getMe = (id: string) => request(app).get('/api/v1/users/me').set(auth(id));
const putMe = (id: string, body: unknown) =>
  request(app)
    .put('/api/v1/users/me')
    .set(auth(id))
    .send(body as object);

describe('GET /api/v1/users/me', () => {
  it('gives my own profile', async () => {
    const user = await createTestUser({ name: 'Ramesh Kumar' });
    await createTestUser({ name: 'Someone Else' });

    const res = await getMe(user.id);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({
      id: user.id,
      name: 'Ramesh Kumar',
      phone: user.phone,
      systemRole: 'USER',
      createdAt: user.createdAt.toISOString(),
    });
    expect(profileResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('never contains the password hash or isActive', async () => {
    const user = await createTestUser({ passwordHash: 'a-very-secret-hash-value' });

    const text = JSON.stringify((await getMe(user.id)).body);

    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('a-very-secret-hash-value');
  });

  it('gives 401 without a token and to a disabled user', async () => {
    const user = await createTestUser({ isActive: false });

    expect((await request(app).get('/api/v1/users/me')).status).toBe(401);
    expect((await getMe(user.id)).status).toBe(401);
  });

  it('is not taken as an id (an admin still gets his own profile)', async () => {
    const admin = await createTestUser({ systemRole: 'ADMIN' });

    const res = await getMe(admin.id);

    expect(res.body.data.user.id).toBe(admin.id);
    expect(res.body.data.user.systemRole).toBe('ADMIN');
  });
});

describe('PUT /api/v1/users/me', () => {
  it('changes the name in the answer and in the database', async () => {
    const user = await createTestUser({ name: 'Old Name', createdAt: new Date('2026-01-01') });
    await new Promise((resolve) => setTimeout(resolve, 20));

    const res = await putMe(user.id, { name: 'New Name' });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: user.id, name: 'New Name', phone: user.phone });
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(saved.name).toBe('New Name');
    expect(saved.updatedAt.getTime()).toBeGreaterThan(user.updatedAt.getTime());
    expect(profileResponseSchema.safeParse(res.body).success).toBe(true);
  });

  it('trims spaces and accepts a Hindi name', async () => {
    const user = await createTestUser();

    expect((await putMe(user.id, { name: '  Ramesh Kumar  ' })).body.data.user.name).toBe(
      'Ramesh Kumar',
    );
    expect((await putMe(user.id, { name: 'रमेश कुमार' })).body.data.user.name).toBe('रमेश कुमार');
  });

  it.each([
    ['missing', {}, 'REQUIRED'],
    ['not text', { name: 5 }, 'REQUIRED'],
    ['empty', { name: '' }, 'TOO_SHORT'],
    ['only spaces', { name: '    ' }, 'TOO_SHORT'],
    ['1 letter', { name: 'A' }, 'TOO_SHORT'],
    ['101 letters', { name: 'a'.repeat(101) }, 'TOO_LONG'],
  ])('refuses a name that is %s with a code', async (_label, body, code) => {
    const user = await createTestUser({ name: 'Keep Me' });

    const res = await putMe(user.id, body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([{ field: 'name', code }]);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Keep Me');
  });

  it('ignores phone, role, isActive, id, passwordHash and createdAt (nothing is saved)', async () => {
    const user = await createTestUser({ name: 'Before', passwordHash: 'original-hash' });
    const before = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    const res = await putMe(user.id, {
      name: 'After',
      phone: '9111111111',
      systemRole: 'ADMIN',
      isActive: false,
      id: '00000000-0000-7000-8000-000000000000',
      passwordHash: 'hacked',
      createdAt: '2000-01-01T00:00:00.000Z',
    });

    expect(res.status).toBe(200);
    const after = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after).toMatchObject({
      id: before.id,
      phone: before.phone,
      systemRole: 'USER',
      isActive: true,
      passwordHash: 'original-hash',
      name: 'After',
    });
    expect(after.createdAt).toEqual(before.createdAt);
    expect(res.body.data.user.systemRole).toBe('USER');
  });

  it('changes only my own row, never another user', async () => {
    const first = await createTestUser({ name: 'First' });
    const second = await createTestUser({ name: 'Second' });

    await putMe(first.id, { name: 'First Changed', id: second.id });
    await putMe(second.id, { name: 'Second Changed' });

    expect((await prisma.user.findUniqueOrThrow({ where: { id: first.id } })).name).toBe(
      'First Changed',
    );
    expect((await prisma.user.findUniqueOrThrow({ where: { id: second.id } })).name).toBe(
      'Second Changed',
    );
  });

  it('gives 401 without a token, with a disabled user, and does not change anything', async () => {
    const user = await createTestUser({ name: 'Disabled', isActive: false });

    const noToken = await request(app).put('/api/v1/users/me').send({ name: 'Hacker' });
    const disabled = await putMe(user.id, { name: 'Hacker' });

    expect(noToken.status).toBe(401);
    expect(disabled.status).toBe(401);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe('Disabled');
  });

  it('checks the login before the body (a bad body without a token is 401)', async () => {
    const res = await request(app).put('/api/v1/users/me').send({ name: '' });

    expect(res.status).toBe(401);
  });

  it('shows the new name in GET /users/me and GET /auth/me', async () => {
    const user = await createTestUser({ name: 'Old' });

    await putMe(user.id, { name: 'Brand New' });

    expect((await getMe(user.id)).body.data.user.name).toBe('Brand New');
    const authMe = await request(app).get('/api/v1/auth/me').set(auth(user.id));
    expect(authMe.body.data.user.name).toBe('Brand New');
  });

  it('refuses a bad JSON body with 400', async () => {
    const user = await createTestUser();

    const res = await request(app)
      .put('/api/v1/users/me')
      .set(auth(user.id))
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});

describe('/users/me documentation', () => {
  it('documents both with bearer security', () => {
    const paths = buildOpenApiDocument().paths;
    const get = paths['/api/v1/users/me']?.get;
    const put = paths['/api/v1/users/me']?.put;

    expect(get?.security).toEqual([{ bearerAuth: [] }]);
    expect(put?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(put?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '429', '500']),
    );
  });
});
