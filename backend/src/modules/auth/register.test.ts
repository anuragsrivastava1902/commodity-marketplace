import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { prisma } from '../../config/prisma';
import { buildOpenApiDocument } from '../../docs/openapi';
import { createTestUser } from '../../../tests/helpers/factories';
import { verifyPassword } from './password';
import { authResponseSchema } from './auth.schema';
import { verifyAccessToken } from './token';

const goodBody = { name: 'Ramesh Kumar', phone: '9876543210', password: 'milk1234' };

function register(body: unknown) {
  return request(app)
    .post('/api/v1/auth/register')
    .send(body as object);
}

function problems(res: request.Response) {
  return res.body.error.details as { field: string; code: string }[];
}

describe('POST /api/v1/auth/register', () => {
  it('creates the user and logs them in (201 with a token)', async () => {
    const res = await register(goodBody);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user).toMatchObject({
      name: 'Ramesh Kumar',
      phone: '9876543210',
      systemRole: 'USER',
    });
    expect(verifyAccessToken(res.body.data.accessToken).userId).toBe(res.body.data.user.id);
  });

  it('keeps only a hash of the password in the database', async () => {
    const res = await register(goodBody);

    const saved = await prisma.user.findUniqueOrThrow({ where: { id: res.body.data.user.id } });
    expect(saved.phone).toBe('9876543210');
    expect(saved.passwordHash).not.toContain('milk1234');
    expect(await verifyPassword('milk1234', saved.passwordHash)).toBe(true);
  });

  it('never sends the password or its hash back', async () => {
    const res = await register(goodBody);

    const text = JSON.stringify(res.body);
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('milk1234');
    expect(text).not.toContain('$2b$');
    expect(Object.keys(res.body.data.user).sort()).toEqual(['id', 'name', 'phone', 'systemRole']);
  });

  it('trims the name', async () => {
    const res = await register({ ...goodBody, name: '  Ramesh Kumar  ' });

    expect(res.body.data.user.name).toBe('Ramesh Kumar');
  });

  it('gives 409 PHONE_TAKEN when the phone is already used', async () => {
    await register(goodBody);

    const res = await register({ ...goodBody, name: 'Someone Else' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(problems(res)).toEqual([{ field: 'phone', code: 'PHONE_TAKEN' }]);
    expect(await prisma.user.count()).toBe(1);
  });

  it('gives 409 when the phone belongs to a user made another way', async () => {
    await createTestUser({ phone: '9876543210' });

    const res = await register(goodBody);

    expect(res.status).toBe(409);
  });

  it('lets only one of two requests at the same moment succeed', async () => {
    const [first, second] = await Promise.all([register(goodBody), register(goodBody)]);

    expect([first.status, second.status].sort()).toEqual([201, 409]);
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    ['too short', 'abc123', [{ field: 'password', code: 'TOO_SHORT' }]],
    ['without a number', 'onlyletters', [{ field: 'password', code: 'NO_NUMBER' }]],
    ['without a letter', '12345678', [{ field: 'password', code: 'NO_LETTER' }]],
    ['too long', 'a1'.repeat(40), [{ field: 'password', code: 'TOO_LONG' }]],
  ])('refuses a weak password (%s) with 400 and a code', async (_name, password, expected) => {
    const res = await register({ ...goodBody, password });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(problems(res)).toEqual(expected);
    expect(await prisma.user.count()).toBe(0);
  });

  it.each([
    ['+919876543210', 'PHONE_MUST_BE_10_DIGITS'],
    ['09876543210', 'PHONE_MUST_BE_10_DIGITS'],
    ['98765 43210', 'PHONE_MUST_BE_10_DIGITS'],
    ['987654321', 'PHONE_MUST_BE_10_DIGITS'],
    ['98765abcde', 'PHONE_MUST_BE_10_DIGITS'],
    ['4876543210', 'PHONE_MUST_START_5_TO_9'],
  ])('refuses the phone "%s"', async (phone, code) => {
    const res = await register({ ...goodBody, phone });

    expect(res.status).toBe(400);
    expect(problems(res)).toEqual([{ field: 'phone', code }]);
  });

  it('refuses a name that is too short or too long', async () => {
    const short = await register({ ...goodBody, name: ' A ' });
    const long = await register({ ...goodBody, name: 'A'.repeat(101) });

    expect(problems(short)).toEqual([{ field: 'name', code: 'TOO_SHORT' }]);
    expect(problems(long)).toEqual([{ field: 'name', code: 'TOO_LONG' }]);
  });

  it('lists every missing field when the body is empty', async () => {
    const res = await register({});

    expect(res.status).toBe(400);
    expect(problems(res)).toEqual([
      { field: 'name', code: 'REQUIRED' },
      { field: 'phone', code: 'REQUIRED' },
      { field: 'password', code: 'REQUIRED' },
    ]);
  });

  it('treats a request without any body like an empty body', async () => {
    const res = await request(app).post('/api/v1/auth/register');

    expect(res.status).toBe(400);
    expect(problems(res)).toHaveLength(3);
  });

  it('refuses values of the wrong type', async () => {
    const res = await register({ name: 123, phone: 9876543210, password: ['milk1234'] });

    expect(res.status).toBe(400);
    expect(problems(res).every((p) => p.code === 'REQUIRED')).toBe(true);
  });

  it('gives INVALID_JSON when the body is not JSON', async () => {
    const res = await request(app)
      .post('/api/v1/auth/register')
      .set('Content-Type', 'application/json')
      .send('{"name": ');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('does not let the caller choose the role or other fields', async () => {
    const res = await register({ ...goodBody, systemRole: 'ADMIN', isActive: false, id: 'x' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.systemRole).toBe('USER');
    const saved = await prisma.user.findUniqueOrThrow({ where: { id: res.body.data.user.id } });
    expect(saved.systemRole).toBe('USER');
    expect(saved.isActive).toBe(true);
    expect(saved.id).not.toBe('x');
  });

  it('matches the documented response shape', async () => {
    const res = await register(goodBody);

    const result = authResponseSchema.safeParse(res.body);
    expect(result.error?.issues ?? []).toEqual([]);
  });

  it('is documented in the OpenAPI document', () => {
    const operation = buildOpenApiDocument().paths['/api/v1/auth/register']?.post;

    expect(operation?.tags).toContain('Auth');
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['201', '400', '409', '429', '500']),
    );
  });
});

describe('register documentation', () => {
  it('describes the phone rule in the request schema', () => {
    const doc = buildOpenApiDocument();

    const schema = doc.components?.schemas?.RegisterRequest as {
      properties: { phone: { pattern: string; example: string } };
    };
    expect(schema.properties.phone.pattern).toBe('^[5-9][0-9]{9}$');
    expect(schema.properties.phone.example).toBe('9876543210');
  });
});
