import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../../app';
import { prisma } from '../../config/prisma';
import { logger } from '../../config/logger';
import { buildOpenApiDocument } from '../../docs/openapi';
import { authResponseSchema } from './auth.schema';
import { logFailedLogin } from './auth.log';
import { verifyAccessToken } from './token';

const PHONE = '9876543210';
const PASSWORD = 'milk1234';

async function registerUser(overrides: Record<string, string> = {}) {
  const res = await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Ramesh Kumar', phone: PHONE, password: PASSWORD, ...overrides });
  expect(res.status).toBe(201);
  return res.body.data.user as { id: string };
}

function login(body: unknown) {
  return request(app)
    .post('/api/v1/auth/login')
    .send(body as object);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('POST /api/v1/auth/login', () => {
  it('logs in with the right phone and password and gives a token that works', async () => {
    const user = await registerUser();

    const res = await login({ phone: PHONE, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toEqual({
      id: user.id,
      name: 'Ramesh Kumar',
      phone: PHONE,
      systemRole: 'USER',
    });
    expect(verifyAccessToken(res.body.data.accessToken).userId).toBe(user.id);
  });

  it('never sends the password or its hash back', async () => {
    await registerUser();

    const res = await login({ phone: PHONE, password: PASSWORD });

    const text = JSON.stringify(res.body);
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain('$2b$');
  });

  it('matches the documented response shape', async () => {
    await registerUser();

    const res = await login({ phone: PHONE, password: PASSWORD });

    expect(authResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('gives the SAME answer for a wrong password and for an unknown phone', async () => {
    await registerUser();

    const wrongPassword = await login({ phone: PHONE, password: 'wrong1234' });
    const unknownPhone = await login({ phone: '9123456789', password: PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownPhone.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownPhone.body);
    expect(wrongPassword.body.error).toEqual({
      code: 'UNAUTHORIZED',
      message: 'Phone number or password is wrong',
      details: [],
    });
  });

  it('still checks a password hash when the phone is unknown (same work, same time)', async () => {
    await registerUser();
    const compare = vi.spyOn(bcrypt, 'compare');

    await login({ phone: '9123456789', password: PASSWORD });
    expect(compare).toHaveBeenCalledTimes(1);

    await login({ phone: PHONE, password: 'wrong1234' });
    expect(compare).toHaveBeenCalledTimes(2);
  });

  it('gives 400 (not 401) for a phone in a wrong format, with the codes of register', async () => {
    const res = await login({ phone: '+919876543210', password: PASSWORD });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([{ field: 'phone', code: 'PHONE_MUST_BE_10_DIGITS' }]);
  });

  it('lists missing fields', async () => {
    const res = await login({});

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([
      { field: 'phone', code: 'REQUIRED' },
      { field: 'password', code: 'REQUIRED' },
    ]);
  });

  it('refuses an empty password with 400', async () => {
    const res = await login({ phone: PHONE, password: '' });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'password', code: 'REQUIRED' }]);
  });

  it('does not check password strength on login (an old weak password can still log in)', async () => {
    const user = await registerUser();
    const bcryptHash = await bcrypt.hash('abc', 4);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: bcryptHash } });

    const res = await login({ phone: PHONE, password: 'abc' });

    expect(res.status).toBe(200);
  });

  it('gives 403 ACCOUNT_DISABLED when the password is right but the account is disabled', async () => {
    const user = await registerUser();
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await login({ phone: PHONE, password: PASSWORD });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
    expect(res.body.data).toBeUndefined();
  });

  it('gives only 401 for a disabled account when the password is wrong', async () => {
    const user = await registerUser();
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });

    const res = await login({ phone: PHONE, password: 'wrong1234' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('writes a failed login to the log with the phone hidden and no password', async () => {
    await registerUser();
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);

    await login({ phone: PHONE, password: 'wrong1234' });
    await login({ phone: '9123456789', password: 'other5678' });

    const logged = JSON.stringify(warn.mock.calls);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(logged).toContain('******3210');
    expect(logged).toContain('WRONG_PASSWORD');
    expect(logged).toContain('UNKNOWN_PHONE');
    expect(logged).not.toContain(PHONE);
    expect(logged).not.toContain('9123456789');
    expect(logged).not.toContain('wrong1234');
    expect(logged).not.toContain('other5678');
  });

  it('is documented in the OpenAPI document', () => {
    const operation = buildOpenApiDocument().paths['/api/v1/auth/login']?.post;

    expect(operation?.tags).toContain('Auth');
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '400', '401', '403', '429', '500']),
    );
  });
});

describe('logFailedLogin', () => {
  it('hides the phone except the last 4 digits', () => {
    const warn = vi.fn();

    logFailedLogin('9876543210', 'WRONG_PASSWORD', { warn });

    expect(warn).toHaveBeenCalledWith(
      { phone: '******3210', reason: 'WRONG_PASSWORD' },
      'Login failed',
    );
  });
});
