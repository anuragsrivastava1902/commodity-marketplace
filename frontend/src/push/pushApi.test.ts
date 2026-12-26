import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setAuthToken, setUnauthorizedHandler } from '../api/client';
import { errorResponse, okResponse } from '../test/helpers';
import { getPushConfig, removePushDevice, resetPushConfigCache } from './pushApi';

beforeEach(() => {
  resetPushConfigCache();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('getPushConfig', () => {
  it('asks the server once and keeps the answer for five minutes', async () => {
    const fake = vi.fn(async () => okResponse({ enabled: true, publicKey: 'K' }));
    vi.stubGlobal('fetch', fake);
    const start = 1_000_000;

    const a = await getPushConfig(start);
    const b = await getPushConfig(start + 4 * 60 * 1000);
    const c = await getPushConfig(start + 6 * 60 * 1000);

    expect([a, b, c]).toEqual(Array(3).fill({ enabled: true, publicKey: 'K' }));
    expect(fake).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed answer, so the next call tries again', async () => {
    const fake = vi
      .fn()
      .mockResolvedValueOnce(errorResponse(500, 'INTERNAL_ERROR'))
      .mockResolvedValueOnce(okResponse({ enabled: false, publicKey: '' }));
    vi.stubGlobal('fetch', fake);

    await expect(getPushConfig(1)).rejects.toThrow();
    await expect(getPushConfig(2)).resolves.toEqual({ enabled: false, publicKey: '' });
    expect(fake).toHaveBeenCalledTimes(2);
  });
});

describe('removePushDevice with the token of the person who left', () => {
  it('sends that token, not the current login, and a 401 does not log anybody out', async () => {
    setAuthToken('current-login');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    const fake = vi.fn(async () => errorResponse(401, 'UNAUTHORIZED'));
    vi.stubGlobal('fetch', fake);

    await expect(removePushDevice('https://push.example.com/1', 'old-token')).rejects.toThrow();

    const [, init] = fake.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer old-token');
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(String(init.body))).toEqual({ endpoint: 'https://push.example.com/1' });
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('uses the current login when no token is given, and a 401 then logs out as before', async () => {
    setAuthToken('current-login');
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    const fake = vi.fn(async () => errorResponse(401, 'UNAUTHORIZED'));
    vi.stubGlobal('fetch', fake);

    await expect(removePushDevice('https://push.example.com/1')).rejects.toThrow();

    const [, init] = fake.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer current-login');
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });
});
