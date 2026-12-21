import { describe, expect, it } from 'vitest';
import { descriptionSchema, priceSchema, quantitySchema } from './listingFields';

const codes = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
  result.success ? [] : result.error!.issues.map((issue) => issue.message);

describe('quantitySchema', () => {
  it.each([1, 500, 12.5, 0.001, 999_999_999])('accepts %s', (value) => {
    expect(quantitySchema.safeParse(value).success).toBe(true);
  });

  it('refuses 0 and negative numbers (TOO_LOW)', () => {
    expect(codes(quantitySchema.safeParse(0))).toEqual(['TOO_LOW']);
    expect(codes(quantitySchema.safeParse(-1))).toEqual(['TOO_LOW']);
  });

  it('refuses more than 3 decimals, and a number that is too big', () => {
    expect(codes(quantitySchema.safeParse(1.2345))).toEqual(['TOO_MANY_DECIMALS']);
    expect(codes(quantitySchema.safeParse(0.0005))).toEqual(['TOO_MANY_DECIMALS']);
    expect(codes(quantitySchema.safeParse(1_000_000_000))).toEqual(['TOO_HIGH']);
  });

  it('says REQUIRED when missing and INVALID for text, null, NaN and Infinity', () => {
    expect(codes(quantitySchema.safeParse(undefined))).toEqual(['REQUIRED']);
    for (const value of ['5', null, NaN, Infinity, true]) {
      expect(codes(quantitySchema.safeParse(value)), String(value)).toEqual(['INVALID']);
    }
  });
});

describe('priceSchema', () => {
  it.each([0.01, 49.99, 50, 9_999_999])('accepts %s', (value) => {
    expect(priceSchema.safeParse(value).success).toBe(true);
  });

  it('refuses 0, negative, more than 2 decimals and too big', () => {
    expect(codes(priceSchema.safeParse(0))).toEqual(['TOO_LOW']);
    expect(codes(priceSchema.safeParse(-5))).toEqual(['TOO_LOW']);
    expect(codes(priceSchema.safeParse(49.999))).toEqual(['TOO_MANY_DECIMALS']);
    expect(codes(priceSchema.safeParse(10_000_000))).toEqual(['TOO_HIGH']);
  });

  it('says REQUIRED when missing and INVALID for text', () => {
    expect(codes(priceSchema.safeParse(undefined))).toEqual(['REQUIRED']);
    expect(codes(priceSchema.safeParse('50'))).toEqual(['INVALID']);
  });
});

describe('descriptionSchema', () => {
  it('trims the text and turns an empty text or null into null', () => {
    expect(descriptionSchema.parse('  Fresh milk  ')).toBe('Fresh milk');
    expect(descriptionSchema.parse('   ')).toBeNull();
    expect(descriptionSchema.parse('')).toBeNull();
    expect(descriptionSchema.parse(null)).toBeNull();
  });

  it('accepts exactly 500 letters and refuses 501 (TOO_LONG)', () => {
    expect(descriptionSchema.safeParse('a'.repeat(500)).success).toBe(true);
    expect(codes(descriptionSchema.safeParse('a'.repeat(501)))).toEqual(['TOO_LONG']);
  });

  it('keeps Hindi text, and says INVALID for a number', () => {
    expect(descriptionSchema.parse('ताज़ा दूध')).toBe('ताज़ा दूध');
    expect(codes(descriptionSchema.safeParse(5))).toEqual(['INVALID']);
  });
});
