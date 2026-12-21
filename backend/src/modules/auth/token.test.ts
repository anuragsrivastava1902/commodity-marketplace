import jwt from 'jsonwebtoken';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../../config/env';
import { UnauthorizedError } from '../../utils/errors';
import { signAccessToken, verifyAccessToken } from './token';

const USER_ID = '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

function base64url(object: object) {
  return Buffer.from(JSON.stringify(object)).toString('base64url');
}

describe('access token', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('gives back the same user id (round trip)', () => {
    const token = signAccessToken(USER_ID);

    expect(verifyAccessToken(token)).toEqual({ userId: USER_ID });
  });

  it('does not put anything else about the user inside', () => {
    const payload = jwt.decode(signAccessToken(USER_ID)) as Record<string, unknown>;

    expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'sub']);
  });

  it('refuses a token signed with another secret', () => {
    const token = jwt.sign({}, 'another-secret-another-secret-123456', {
      subject: USER_ID,
      expiresIn: '1h',
    });

    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it('refuses a token that was changed', () => {
    const [header, , signature] = signAccessToken(USER_ID).split('.');
    const fakePayload = base64url({
      sub: 'someone-else',
      exp: Math.floor(Date.now() / 1000) + 3600,
    });

    expect(() => verifyAccessToken(`${header}.${fakePayload}.${signature}`)).toThrow(
      UnauthorizedError,
    );
  });

  it('refuses an expired token', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    const token = signAccessToken(USER_ID);

    // The token lasts 7 days: still good after 6 days, not after 8 days.
    vi.setSystemTime(new Date('2026-12-07T10:00:00Z'));
    expect(verifyAccessToken(token)).toEqual({ userId: USER_ID });

    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it('refuses a token that says "alg: none" (no signature)', () => {
    const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: USER_ID })}.`;

    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it('refuses a token that uses another algorithm', () => {
    const token = jwt.sign({}, env.JWT_SECRET, {
      algorithm: 'HS512',
      subject: USER_ID,
      expiresIn: '1h',
    });

    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it('refuses a token without a user id', () => {
    const token = jwt.sign({}, env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });

    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it('refuses a token whose user id is not a UUID', () => {
    const token = jwt.sign({}, env.JWT_SECRET, {
      algorithm: 'HS256',
      subject: 'not-an-id',
      expiresIn: '1h',
    });

    expect(() => verifyAccessToken(token)).toThrow(UnauthorizedError);
  });

  it.each(['', 'abc', 'a.b.c', 'Bearer xyz'])('refuses the text "%s"', (text) => {
    expect(() => verifyAccessToken(text)).toThrow(UnauthorizedError);
  });

  it('gives the same safe message for every problem', () => {
    const messages = ['', 'abc', signAccessToken(USER_ID) + 'x'].map((token) => {
      try {
        verifyAccessToken(token);
        return 'no error';
      } catch (error) {
        return (error as Error).message;
      }
    });

    expect(new Set(messages).size).toBe(1);
  });
});
