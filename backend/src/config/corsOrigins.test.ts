import { describe, expect, it } from 'vitest';
import { parseCorsOrigins } from './corsOrigins';

describe('parseCorsOrigins', () => {
  it('accepts one address', () => {
    expect(parseCorsOrigins('http://localhost:5173')).toEqual({
      origins: ['http://localhost:5173'],
    });
  });

  it('accepts several addresses and ignores spaces and empty parts', () => {
    expect(parseCorsOrigins(' https://a.onrender.com , https://www.b.in,, ').origins).toEqual([
      'https://a.onrender.com',
      'https://www.b.in',
    ]);
  });

  it('removes a slash at the end and repeated addresses', () => {
    expect(parseCorsOrigins('https://a.com/,https://a.com').origins).toEqual(['https://a.com']);
  });

  it.each(['*', 'https://*.a.com', 'a.com', 'https://a.com/app', 'ftp://a.com', 'https://a b.com'])(
    'rejects %s',
    (bad) => {
      const result = parseCorsOrigins(bad);
      expect(result.origins).toEqual([]);
      expect(result.error).toBeTruthy();
    },
  );

  it('rejects one bad address among good ones', () => {
    expect(parseCorsOrigins('https://a.com,*').error).toContain('"*"');
  });

  it('rejects an empty list', () => {
    expect(parseCorsOrigins(' , ').error).toBeTruthy();
  });
});
