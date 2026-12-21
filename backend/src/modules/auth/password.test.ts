import { describe, expect, it } from 'vitest';
import { hashPassword, validatePasswordStrength, verifyPassword } from './password';

describe('validatePasswordStrength', () => {
  it('accepts a good password', () => {
    expect(validatePasswordStrength('milk1234')).toEqual([]);
  });

  it('accepts a password with Hindi letters and a number', () => {
    expect(validatePasswordStrength('दूध12345')).toEqual([]);
  });

  it('refuses a password that is too short', () => {
    expect(validatePasswordStrength('abc1234')).toContain('TOO_SHORT');
  });

  it('refuses a password that is too long (more than 72 bytes)', () => {
    expect(validatePasswordStrength('a1'.repeat(37))).toContain('TOO_LONG');
    expect(validatePasswordStrength('a1'.repeat(36))).toEqual([]);
  });

  it('counts bytes, not letters, for the long limit', () => {
    // 25 Hindi letters are 75 bytes
    expect(validatePasswordStrength('द'.repeat(25) + '1')).toContain('TOO_LONG');
  });

  it('refuses a password without a number', () => {
    expect(validatePasswordStrength('onlyletters')).toEqual(['NO_NUMBER']);
  });

  it('refuses a password without a letter', () => {
    expect(validatePasswordStrength('12345678')).toEqual(['NO_LETTER']);
  });

  it('reports every problem at once', () => {
    expect(validatePasswordStrength('')).toEqual(['TOO_SHORT', 'NO_LETTER', 'NO_NUMBER']);
  });
});

describe('hashPassword and verifyPassword', () => {
  it('does not keep the password in the hash', async () => {
    const hash = await hashPassword('milk1234');

    expect(hash).not.toContain('milk1234');
    expect(hash).toMatch(/^\$2[aby]\$/);
  });

  it('gives a different hash each time for the same password', async () => {
    const [first, second] = await Promise.all([hashPassword('milk1234'), hashPassword('milk1234')]);

    expect(first).not.toBe(second);
  });

  it('accepts the right password', async () => {
    const hash = await hashPassword('milk1234');

    expect(await verifyPassword('milk1234', hash)).toBe(true);
  });

  it('refuses a wrong password', async () => {
    const hash = await hashPassword('milk1234');

    expect(await verifyPassword('milk12345', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });
});
