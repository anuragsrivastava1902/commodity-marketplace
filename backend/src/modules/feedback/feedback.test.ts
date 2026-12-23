import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { createTestUser } from '../../../tests/helpers/factories';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { signAccessToken } from '../auth/token';
import { feedbackListResponseSchema } from './feedback.schema';

const valid = { category: 'PROBLEM', message: 'The price box is hard to see.' };

function send(token: string | null, body: unknown, userAgent?: string) {
  const req = request(app).post('/api/v1/feedback');
  if (userAgent) req.set('User-Agent', userAgent);
  return (token ? req.set('Authorization', `Bearer ${token}`) : req).send(body as object);
}

function list(token: string | null, query = '') {
  const req = request(app).get(`/api/v1/feedback${query}`);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
}

async function makeAdmin() {
  return createTestUser({ name: 'Admin Person', systemRole: 'ADMIN' });
}

describe('POST /api/v1/feedback', () => {
  it('gives 401 without a token and saves nothing', async () => {
    const res = await send(null, valid);

    expect(res.status).toBe(401);
    expect(await prisma.feedback.count()).toBe(0);
  });

  it('saves the feedback of a logged-in person with status NEW and returns only the id', async () => {
    const user = await createTestUser();

    const res = await send(
      signAccessToken(user.id),
      { ...valid, page: '/marketplace' },
      'TestPhone/1',
    );

    expect(res.status).toBe(201);
    expect(Object.keys(res.body.data)).toEqual(['id']);
    const row = await prisma.feedback.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row).toMatchObject({
      userId: user.id,
      category: 'PROBLEM',
      message: 'The price box is hard to see.',
      page: '/marketplace',
      userAgent: 'TestPhone/1',
      status: 'NEW',
    });
  });

  it('takes the sender from the login, not from the body', async () => {
    const user = await createTestUser();
    const other = await createTestUser();

    const res = await send(signAccessToken(user.id), {
      ...valid,
      userId: other.id,
      status: 'DONE',
    });

    expect(res.status).toBe(201);
    const row = await prisma.feedback.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.userId).toBe(user.id);
    expect(row.status).toBe('NEW');
  });

  it('trims the message and keeps the page empty when it is not sent', async () => {
    const user = await createTestUser();

    const res = await send(signAccessToken(user.id), { category: 'IDEA', message: '  Hello  ' });

    const row = await prisma.feedback.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.message).toBe('Hello');
    expect(row.page).toBeNull();
  });

  it('cuts a very long browser text', async () => {
    const user = await createTestUser();

    const res = await send(signAccessToken(user.id), valid, 'x'.repeat(2000));

    const row = await prisma.feedback.findUniqueOrThrow({ where: { id: res.body.data.id } });
    expect(row.userAgent).toHaveLength(300);
  });

  it.each([
    ['no message', { category: 'IDEA' }, 'REQUIRED'],
    ['an empty message', { category: 'IDEA', message: '   ' }, 'REQUIRED'],
    ['a message of 1001 letters', { category: 'IDEA', message: 'a'.repeat(1001) }, 'TOO_LONG'],
    ['no category', { message: 'Hi' }, 'REQUIRED'],
    ['a wrong category', { category: 'RUDE', message: 'Hi' }, 'INVALID'],
    ['a page of 201 letters', { ...valid, page: 'p'.repeat(201) }, 'TOO_LONG'],
  ])('gives 400 for %s', async (_name, body, code) => {
    const user = await createTestUser();

    const res = await send(signAccessToken(user.id), body);

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.error.details)).toContain(code);
    expect(await prisma.feedback.count()).toBe(0);
  });

  it('accepts a message of exactly 1000 letters', async () => {
    const user = await createTestUser();

    const res = await send(signAccessToken(user.id), { ...valid, message: 'a'.repeat(1000) });

    expect(res.status).toBe(201);
  });

  it('gives 401 to a disabled person', async () => {
    const user = await createTestUser({ isActive: false });

    const res = await send(signAccessToken(user.id), valid);

    expect(res.status).toBe(401);
  });
});

describe('GET /api/v1/feedback (admin)', () => {
  async function addFeedback(userId: string, message: string, createdAt: Date, status = 'NEW') {
    return prisma.feedback.create({
      data: { userId, category: 'IDEA', message, createdAt, status: status as 'NEW' },
    });
  }

  it('gives 401 without a token and 403 to a normal user', async () => {
    const user = await createTestUser();

    expect((await list(null)).status).toBe(401);
    const res = await list(signAccessToken(user.id));
    expect(res.status).toBe(403);
    expect(res.body.data).toBeUndefined();
  });

  it('checks the login and role before the query (a bad query from a normal user is 403)', async () => {
    const user = await createTestUser();

    expect((await list(signAccessToken(user.id), '?page=0')).status).toBe(403);
  });

  it('lists newest first with the sender name and phone, and a total', async () => {
    const admin = await makeAdmin();
    const user = await createTestUser({ name: 'Ramesh' });
    await addFeedback(user.id, 'old', new Date('2026-01-01T00:00:00Z'));
    await addFeedback(user.id, 'new', new Date('2026-01-02T00:00:00Z'));

    const res = await list(signAccessToken(admin.id));

    expect(res.status).toBe(200);
    expect(res.body.data.map((f: { message: string }) => f.message)).toEqual(['new', 'old']);
    expect(res.body.data[0].user).toEqual({ id: user.id, name: 'Ramesh', phone: user.phone });
    expect(res.body.meta).toMatchObject({ page: 1, total: 2 });
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
  });

  it('filters by status and the total follows the filter', async () => {
    const admin = await makeAdmin();
    const user = await createTestUser();
    await addFeedback(user.id, 'a', new Date('2026-01-01T00:00:00Z'), 'NEW');
    await addFeedback(user.id, 'b', new Date('2026-01-02T00:00:00Z'), 'DONE');

    const res = await list(signAccessToken(admin.id), '?status=DONE');

    expect(res.body.data.map((f: { message: string }) => f.message)).toEqual(['b']);
    expect(res.body.meta.total).toBe(1);
  });

  it('gives 400 for a wrong status and an empty page after the last one', async () => {
    const admin = await makeAdmin();
    const token = signAccessToken(admin.id);

    expect((await list(token, '?status=OPEN')).status).toBe(400);
    const res = await list(token, '?page=5');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  it('matches the documented answer shape', async () => {
    const admin = await makeAdmin();
    const user = await createTestUser();
    await addFeedback(user.id, 'x', new Date());

    const res = await list(signAccessToken(admin.id));

    expect(feedbackListResponseSchema.safeParse(res.body).success).toBe(true);
  });
});

describe('PATCH /api/v1/feedback/:id/status (admin)', () => {
  function patch(token: string | null, id: string, body: unknown) {
    const req = request(app).patch(`/api/v1/feedback/${id}/status`);
    return (token ? req.set('Authorization', `Bearer ${token}`) : req).send(body as object);
  }

  it('lets an admin change the status', async () => {
    const admin = await makeAdmin();
    const user = await createTestUser();
    const row = await prisma.feedback.create({
      data: { userId: user.id, category: 'IDEA', message: 'x' },
    });

    const res = await patch(signAccessToken(admin.id), row.id, { status: 'SEEN' });

    expect(res.status).toBe(200);
    expect(res.body.data.feedback.status).toBe('SEEN');
    expect((await prisma.feedback.findUniqueOrThrow({ where: { id: row.id } })).status).toBe(
      'SEEN',
    );
  });

  it('gives 401 without a token and 403 to the sender (a normal user)', async () => {
    const user = await createTestUser();
    const row = await prisma.feedback.create({
      data: { userId: user.id, category: 'IDEA', message: 'x' },
    });

    expect((await patch(null, row.id, { status: 'DONE' })).status).toBe(401);
    expect((await patch(signAccessToken(user.id), row.id, { status: 'DONE' })).status).toBe(403);
    expect((await prisma.feedback.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('NEW');
  });

  it('gives 404 for an unknown id, 400 for a bad id or a bad status', async () => {
    const admin = await makeAdmin();
    const token = signAccessToken(admin.id);

    expect(
      (await patch(token, '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', { status: 'DONE' })).status,
    ).toBe(404);
    expect((await patch(token, 'not-an-id', { status: 'DONE' })).status).toBe(400);
    expect(
      (await patch(token, '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', { status: 'WAT' })).status,
    ).toBe(400);
  });
});

describe('the documentation', () => {
  it('lists the three feedback endpoints', () => {
    const paths = buildOpenApiDocument().paths ?? {};

    expect(paths['/api/v1/feedback']).toHaveProperty('post');
    expect(paths['/api/v1/feedback']).toHaveProperty('get');
    expect(paths['/api/v1/feedback/{id}/status']).toHaveProperty('patch');
  });
});
