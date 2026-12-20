import request from 'supertest';
import { describe, expect, it } from 'vitest';
import app from '../../app';

describe('GET /api/v1/health', () => {
  it('returns the standard success response', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
  });

  it('tells which environment it runs in', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.body.data.environment).toBe('test');
  });
});
