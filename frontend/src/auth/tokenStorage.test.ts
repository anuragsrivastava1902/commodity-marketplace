import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearToken, getToken, saveToken } from './tokenStorage';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('tokenStorage', () => {
  it('saves, reads and clears the token', () => {
    expect(getToken()).toBeNull();

    saveToken('abc');
    expect(getToken()).toBe('abc');

    clearToken();
    expect(getToken()).toBeNull();
  });

  it('does not crash when the browser blocks storage', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(getToken()).toBeNull();
    expect(() => saveToken('abc')).not.toThrow();
    expect(() => clearToken()).not.toThrow();
  });
});
