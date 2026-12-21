import { describe, expect, it } from 'vitest';
import { decimalPlaces } from './decimals';

describe('decimalPlaces', () => {
  it.each([
    [0, 0],
    [5, 0],
    [4.5, 1],
    [49.99, 2],
    [0.001, 3],
    [0.1235, 4],
    [-12.25, 2],
    [1e-7, 7],
    [1.5e-7, 8],
    [1e21, 0],
  ])('%s has %s decimals', (value, expected) => {
    expect(decimalPlaces(value)).toBe(expected);
  });
});
