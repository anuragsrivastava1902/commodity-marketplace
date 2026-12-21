import { describe, expect, it } from 'vitest';
import { canChange, isEditable, type ListingStatus } from './listingStatus';

const ALL: ListingStatus[] = [
  'DRAFT',
  'ACTIVE',
  'PARTIALLY_FULFILLED',
  'SOLD',
  'EXPIRED',
  'CANCELLED',
];

describe('canChange', () => {
  it.each([
    ['DRAFT', 'ACTIVE'],
    ['DRAFT', 'CANCELLED'],
    ['ACTIVE', 'CANCELLED'],
  ] as const)('allows %s -> %s', (from, to) => {
    expect(canChange(from, to)).toBe(true);
  });

  it('refuses every other change (all 36 pairs checked)', () => {
    const allowed = new Set(['DRAFT>ACTIVE', 'DRAFT>CANCELLED', 'ACTIVE>CANCELLED']);

    for (const from of ALL) {
      for (const to of ALL) {
        expect(canChange(from, to), `${from} -> ${to}`).toBe(allowed.has(`${from}>${to}`));
      }
    }
  });

  it('never leaves CANCELLED, SOLD or EXPIRED, and never goes back to DRAFT', () => {
    for (const final of ['CANCELLED', 'SOLD', 'EXPIRED'] as const) {
      for (const to of ALL) expect(canChange(final, to)).toBe(false);
    }
    for (const from of ALL) expect(canChange(from, 'DRAFT')).toBe(false);
  });

  it('refuses a change to the same status', () => {
    for (const status of ALL) expect(canChange(status, status)).toBe(false);
  });
});

describe('isEditable', () => {
  it('is true for DRAFT and ACTIVE only', () => {
    expect(ALL.filter(isEditable)).toEqual(['DRAFT', 'ACTIVE']);
  });
});
