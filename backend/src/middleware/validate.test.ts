import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from './errorHandler';
import { validate } from './validate';

// A tiny app that only has the middleware under test.
const app = express();
app.use(express.json());
app.post(
  '/things/:id',
  validate({
    body: z.object({ name: z.string({ error: 'REQUIRED' }).min(2, 'TOO_SHORT') }),
    query: z.object({ page: z.coerce.number().int().min(1).default(1) }),
    params: z.object({ id: z.string().uuid() }),
  }),
  (req, res) => {
    res.json({ body: req.body, validated: req.validated });
  },
);
app.use(errorHandler);

const ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

describe('validate middleware', () => {
  it('passes good values on, with query numbers converted and unknown body fields removed', async () => {
    const res = await request(app).post(`/things/${ID}?page=3`).send({ name: 'Milk', extra: 1 });

    expect(res.status).toBe(200);
    expect(res.body.body).toEqual({ name: 'Milk' });
    expect(res.body.validated).toEqual({ query: { page: 3 }, params: { id: ID } });
  });

  it('uses defaults for a missing query value', async () => {
    const res = await request(app).post(`/things/${ID}`).send({ name: 'Milk' });

    expect(res.body.validated.query).toEqual({ page: 1 });
  });

  it('collects problems from body, query and params in one 400 answer', async () => {
    const res = await request(app).post('/things/not-an-id?page=0').send({ name: 'x' });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
    expect(res.body.error.details).toEqual([
      { field: 'name', code: 'TOO_SHORT' },
      { field: 'page', code: 'INVALID' },
      { field: 'id', code: 'INVALID' },
    ]);
  });
});
