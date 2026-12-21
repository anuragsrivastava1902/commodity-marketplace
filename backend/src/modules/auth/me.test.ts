import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';
import { buildOpenApiDocument } from '../../docs/openapi';
import { meResponseSchema } from './auth.schema';

async function registerAndLogin() {
  await request(app)
    .post('/api/v1/auth/register')
    .send({ name: 'Ramesh Kumar', phone: '9876543210', password: 'milk1234' });
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ phone: '9876543210', password: 'milk1234' });
  return res.body.data.accessToken as string;
}

describe('GET /api/v1/auth/me', () => {
  it('returns the logged-in user', async () => {
    const token = await registerAndLogin();

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({
      name: 'Ramesh Kumar',
      phone: '9876543210',
      systemRole: 'USER',
    });
  });

  it('never returns the password hash', async () => {
    const token = await registerAndLogin();

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(Object.keys(res.body.data.user).sort()).toEqual(['id', 'name', 'phone', 'systemRole']);
  });

  it('matches the documented response shape', async () => {
    const token = await registerAndLogin();

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);

    expect(meResponseSchema.safeParse(res.body).error?.issues ?? []).toEqual([]);
  });

  it('gives 401 without a token', async () => {
    const res = await request(app).get('/api/v1/auth/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('is documented with the bearer security scheme', () => {
    const operation = buildOpenApiDocument().paths['/api/v1/auth/me']?.get;

    expect(operation?.security).toEqual([{ bearerAuth: [] }]);
    expect(Object.keys(operation?.responses ?? {})).toEqual(
      expect.arrayContaining(['200', '401', '500']),
    );
  });
});
