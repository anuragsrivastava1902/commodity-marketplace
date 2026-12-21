import { describe, expect, it } from 'vitest';
import { isValidPhone, maskPhone, phoneSchema } from './phone';

describe('isValidPhone', () => {
  it.each(['5876543210', '6876543210', '7876543210', '8876543210', '9876543210'])(
    'accepts %s (starts with 5 to 9)',
    (phone) => {
      expect(isValidPhone(phone)).toBe(true);
    },
  );

  it.each([
    ['9 digits', '987654321'],
    ['11 digits', '98765432101'],
    ['starts with 0', '0876543210'],
    ['starts with 1', '1876543210'],
    ['starts with 4', '4876543210'],
    ['with +91', '+919876543210'],
    ['with 91 in front', '919876543210'],
    ['with a 0 in front', '09876543210'],
    ['with a space', '98765 43210'],
    ['with a dash', '98765-43210'],
    ['with letters', '98765abcde'],
    ['empty', ''],
    ['only spaces', '          '],
  ])('refuses a phone %s', (_name, phone) => {
    expect(isValidPhone(phone)).toBe(false);
  });

  it('refuses things that are not text', () => {
    expect(isValidPhone(null)).toBe(false);
    expect(isValidPhone(undefined)).toBe(false);
    expect(isValidPhone(9876543210)).toBe(false);
  });
});

describe('phoneSchema', () => {
  it('passes a good phone through unchanged', () => {
    expect(phoneSchema.parse('9876543210')).toBe('9876543210');
  });

  it('gives a code for "not 10 digits"', () => {
    for (const bad of ['987654321', '+919876543210', '98765 43210', '']) {
      const result = phoneSchema.safeParse(bad);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].message).toBe('PHONE_MUST_BE_10_DIGITS');
    }
  });

  it('gives a different code for "must start with 5 to 9"', () => {
    const result = phoneSchema.safeParse('4876543210');
    expect(result.error?.issues[0].message).toBe('PHONE_MUST_START_5_TO_9');
  });
});

describe('maskPhone', () => {
  it('shows only the last 4 digits', () => {
    expect(maskPhone('9876543210')).toBe('******3210');
  });

  it('does not fail on short text', () => {
    expect(maskPhone('12')).toBe('12');
  });
});

describe('phoneSchema (missing value)', () => {
  it('gives the code REQUIRED when the value is missing or not text', () => {
    expect(phoneSchema.safeParse(undefined).error?.issues[0].message).toBe('REQUIRED');
    expect(phoneSchema.safeParse(9876543210).error?.issues[0].message).toBe('REQUIRED');
  });
});
