import { describe, expect, it } from 'vitest';
import { paginationQuerySchema } from '../docs/shared';
import { buildMeta, getPagination } from './pagination';

describe('getPagination', () => {
  it.each([
    [
      { page: 1, pageSize: 20 },
      { skip: 0, take: 20 },
    ],
    [
      { page: 2, pageSize: 20 },
      { skip: 20, take: 20 },
    ],
    [
      { page: 3, pageSize: 5 },
      { skip: 10, take: 5 },
    ],
    [
      { page: 1, pageSize: 100 },
      { skip: 0, take: 100 },
    ],
  ])('turns %j into %j', (input, expected) => {
    expect(getPagination(input)).toEqual(expected);
  });
});

describe('buildMeta', () => {
  it('returns page, pageSize and the total', () => {
    expect(buildMeta({ page: 2, pageSize: 10 }, 134)).toEqual({
      page: 2,
      pageSize: 10,
      total: 134,
    });
  });
});

describe('paginationQuerySchema', () => {
  it('uses page 1 and pageSize 20 when nothing is sent', () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
  });

  it('turns text numbers from the address into numbers', () => {
    expect(paginationQuerySchema.parse({ page: '3', pageSize: '50' })).toEqual({
      page: 3,
      pageSize: 50,
    });
  });

  it.each([
    [{ page: '0' }],
    [{ page: '-1' }],
    [{ page: '1.5' }],
    [{ page: 'abc' }],
    [{ pageSize: '0' }],
    [{ pageSize: '101' }],
    [{ pageSize: 'abc' }],
  ])('refuses %j', (input) => {
    expect(paginationQuerySchema.safeParse(input).success).toBe(false);
  });
});
