import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createTestUser } from '../../tests/helpers/factories';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { signAccessToken } from '../modules/auth/token';
import { optionalAuth, requireAuth, requireRole } from './auth';
import { errorHandler } from './errorHandler';

// A tiny app with two routes to test the middleware.
const app = express();
app.get('/private', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
app.get('/admin-only', requireAuth, requireRole('ADMIN'), (_req, res) => {
  res.json({ ok: true });
});
app.get('/maybe', optionalAuth, (req, res) => {
  res.json({ user: req.user ?? null });
});
// Wrong on purpose: requireRole without requireAuth in front of it.
app.get('/forgot-auth', requireRole('ADMIN'), (_req, res) => {
  res.json({ ok: true });
});
app.use(errorHandler);

const SAFE = { code: 'UNAUTHORIZED', message: 'You must log in to do this', details: [] };

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

describe('requireAuth', () => {
  it('lets a good token in and gives the user (without the password hash)', async () => {
    const user = await createTestUser({ name: 'Sita Devi' });

    const res = await request(app)
      .get('/private')
      .set(bearer(signAccessToken(user.id)));

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: user.id,
      name: 'Sita Devi',
      phone: user.phone,
      systemRole: 'USER',
    });
  });

  it('gives the same safe 401 for every kind of bad login', async () => {
    const user = await createTestUser();
    const now = Math.floor(Date.now() / 1000);
    const good = signAccessToken(user.id);

    const cases: Record<string, Record<string, string>> = {
      'no header': {},
      'Basic instead of Bearer': { Authorization: 'Basic abc123' },
      'only the word Bearer': { Authorization: 'Bearer' },
      'empty token': { Authorization: 'Bearer ' },
      'two tokens': { Authorization: `Bearer ${good} ${good}` },
      'a made-up token': bearer('abc.def.ghi'),
      'a changed token': bearer(`${good.slice(0, -3)}abc`),
      'another secret': bearer(jwt.sign({}, 'x'.repeat(40), { subject: user.id, expiresIn: '1h' })),
      'an expired token': bearer(
        jwt.sign({ exp: now - 60 }, env.JWT_SECRET, { subject: user.id, algorithm: 'HS256' }),
      ),
    };

    for (const [name, headers] of Object.entries(cases)) {
      const res = await request(app).get('/private').set(headers);

      expect(res.status, name).toBe(401);
      expect(res.body.error, name).toEqual(SAFE);
    }
  });

  it('accepts "bearer" in small letters', async () => {
    const user = await createTestUser();

    const res = await request(app)
      .get('/private')
      .set({ Authorization: `bearer ${signAccessToken(user.id)}` });

    expect(res.status).toBe(200);
  });

  it('refuses a good token of a user who was deleted after logging in', async () => {
    const user = await createTestUser();
    const token = signAccessToken(user.id);
    await prisma.user.delete({ where: { id: user.id } });

    const res = await request(app).get('/private').set(bearer(token));

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual(SAFE);
  });

  it('refuses a good token of a user who was disabled after logging in', async () => {
    const user = await createTestUser();
    const token = signAccessToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await request(app).get('/private').set(bearer(token));

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual(SAFE);
  });

  it('refuses a token whose user id is not a valid id', async () => {
    const res = await request(app)
      .get('/private')
      .set(bearer(signAccessToken('not-an-id')));

    expect(res.status).toBe(401);
  });
});

describe('requireRole', () => {
  it('lets an admin in', async () => {
    const admin = await createTestUser();
    await prisma.user.update({ where: { id: admin.id }, data: { systemRole: 'ADMIN' } });

    const res = await request(app)
      .get('/admin-only')
      .set(bearer(signAccessToken(admin.id)));

    expect(res.status).toBe(200);
  });

  it('gives 403 to a normal user', async () => {
    const user = await createTestUser();

    const res = await request(app)
      .get('/admin-only')
      .set(bearer(signAccessToken(user.id)));

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('gives 401 (not 403) to someone who is not logged in', async () => {
    const res = await request(app).get('/admin-only');

    expect(res.status).toBe(401);
  });

  it('keeps everyone out when requireAuth was forgotten on the route', async () => {
    const res = await request(app).get('/forgot-auth');

    expect(res.status).toBe(401);
  });

  it('uses the role from the database, not from the token', async () => {
    const user = await createTestUser();
    const token = signAccessToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { systemRole: 'ADMIN' } });

    expect((await request(app).get('/admin-only').set(bearer(token))).status).toBe(200);

    await prisma.user.update({ where: { id: user.id }, data: { systemRole: 'USER' } });

    expect((await request(app).get('/admin-only').set(bearer(token))).status).toBe(403);
  });
});

describe('optionalAuth', () => {
  it('lets a visitor (no header) in, with no user', async () => {
    const res = await request(app).get('/maybe');

    expect(res.status).toBe(200);
    expect(res.body.user).toBeNull();
  });

  it('gives the user when the token is good', async () => {
    const user = await createTestUser({ name: 'Sita Devi' });

    const res = await request(app)
      .get('/maybe')
      .set(bearer(signAccessToken(user.id)));

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ id: user.id, name: 'Sita Devi' });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('is NOT a way around the login: every bad header is the same safe 401 as requireAuth', async () => {
    const user = await createTestUser();
    const now = Math.floor(Date.now() / 1000);
    const good = signAccessToken(user.id);

    const cases: Record<string, Record<string, string>> = {
      'an empty header': { Authorization: '' },
      'Basic instead of Bearer': { Authorization: 'Basic abc123' },
      'only the word Bearer': { Authorization: 'Bearer' },
      'two tokens': { Authorization: `Bearer ${good} ${good}` },
      'a made-up token': bearer('abc.def.ghi'),
      'an expired token': bearer(
        jwt.sign({ exp: now - 60 }, env.JWT_SECRET, { subject: user.id, algorithm: 'HS256' }),
      ),
    };

    for (const [name, headers] of Object.entries(cases)) {
      const res = await request(app).get('/maybe').set(headers);

      expect(res.status, name).toBe(401);
      expect(res.body.error, name).toEqual(SAFE);
    }
  });

  it('gives 401 for the token of a user who was disabled after login', async () => {
    const user = await createTestUser();
    const token = signAccessToken(user.id);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await request(app).get('/maybe').set(bearer(token));

    expect(res.status).toBe(401);
    expect(res.body.error).toEqual(SAFE);
  });
});
