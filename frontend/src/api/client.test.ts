import { afterEach, describe, expect, it } from 'vitest';
import { errorResponse, mockFetch, okResponse } from '../test/helpers';
import {
  api,
  ApiError,
  isWaking,
  request,
  setAuthToken,
  setRetryConfig,
  setUnauthorizedHandler,
  subscribeWaking,
  wakeServer,
} from './client';

describe('API client', () => {
  it('calls the versioned API address and returns the data', async () => {
    const fake = mockFetch(okResponse({ status: 'ok' }));

    const data = await api.get<{ status: string }>('/health');

    expect(data).toEqual({ status: 'ok' });
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/health');
  });

  it('returns the page information (meta) for lists', async () => {
    mockFetch(okResponse([1, 2], { page: 1, pageSize: 20, total: 2 }));

    const result = await request<number[]>('/things');

    expect(result.data).toEqual([1, 2]);
    expect(result.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
  });

  it('turns an error answer into an ApiError with the right code', async () => {
    mockFetch(errorResponse(404, 'NOT_FOUND', 'Route not found'));

    const error = await api.get('/nothing').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, code: 'NOT_FOUND', message: 'Route not found' });
  });

  it('turns a connection failure into NETWORK_ERROR', async () => {
    mockFetch(new TypeError('Failed to fetch'));

    await expect(api.get('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('turns an answer in a different format into UNKNOWN_ERROR', async () => {
    mockFetch(new Response(JSON.stringify({ hello: 'world' }), { status: 200 }));

    await expect(api.get('/health')).rejects.toMatchObject({ code: 'UNKNOWN_ERROR' });
  });

  it('turns an answer that is not JSON into UNKNOWN_ERROR', async () => {
    mockFetch(new Response('<html>Bad gateway</html>', { status: 502 }));

    await expect(api.get('/health')).rejects.toMatchObject({ status: 502, code: 'UNKNOWN_ERROR' });
  });

  it('sends the login token only when one is set', async () => {
    const fake = mockFetch(okResponse({}), okResponse({}));

    await api.get('/me');
    setAuthToken('abc123');
    await api.get('/me');

    expect(fake.mock.calls[0][1].headers.Authorization).toBeUndefined();
    expect(fake.mock.calls[1][1].headers.Authorization).toBe('Bearer abc123');
  });

  it('sends a JSON body with the right header', async () => {
    const fake = mockFetch(okResponse({ id: 1 }));

    await api.post('/things', { name: 'Milk' });

    const [, options] = fake.mock.calls[0];
    expect(options.method).toBe('POST');
    expect(options.headers['Content-Type']).toBe('application/json');
    expect(options.body).toBe(JSON.stringify({ name: 'Milk' }));
  });

  it('calls the 401 handler only when a token was set', async () => {
    let calls = 0;
    setUnauthorizedHandler(() => (calls += 1));
    mockFetch(errorResponse(401, 'UNAUTHORIZED'), errorResponse(401, 'UNAUTHORIZED'));

    await api.get('/me').catch(() => undefined);
    expect(calls).toBe(0);

    setAuthToken('abc123');
    await api.get('/me').catch(() => undefined);
    expect(calls).toBe(1);
  });
});

describe('API client: a sleeping server', () => {
  afterEach(() => setRetryConfig({ attempts: 1, delayMs: 0 }));

  const bad = () => new Response('Bad gateway', { status: 502 });

  it('tries a read again after a connection failure and a 502, then gives the data', async () => {
    setRetryConfig({ attempts: 5, delayMs: 1 });
    const fake = mockFetch(new TypeError('Failed to fetch'), bad(), okResponse({ status: 'ok' }));

    const data = await api.get<{ status: string }>('/health');

    expect(data).toEqual({ status: 'ok' });
    expect(fake).toHaveBeenCalledTimes(3);
  });

  it('gives NETWORK_ERROR after the last try', async () => {
    setRetryConfig({ attempts: 3, delayMs: 1 });
    const fake = mockFetch(
      new TypeError('x'),
      new TypeError('x'),
      new TypeError('x'),
      okResponse({ never: true }),
    );

    await expect(api.get('/health')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(fake).toHaveBeenCalledTimes(3);
  });

  it('never repeats a POST (it could save the same thing twice)', async () => {
    setRetryConfig({ attempts: 5, delayMs: 1 });
    const fake = mockFetch(new TypeError('Failed to fetch'), okResponse({ id: 1 }));

    await expect(api.post('/things', { a: 1 })).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    expect(fake).toHaveBeenCalledTimes(1);
  });

  it('does not repeat a normal error answer', async () => {
    setRetryConfig({ attempts: 5, delayMs: 1 });
    const fake = mockFetch(errorResponse(404, 'NOT_FOUND'), okResponse({}));

    await expect(api.get('/nothing')).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(fake).toHaveBeenCalledTimes(1);
  });

  it('is "waking" only while it waits, and tells the listeners', async () => {
    setRetryConfig({ attempts: 5, delayMs: 20 });
    mockFetch(bad(), okResponse({ ok: true }));
    const seen: boolean[] = [];
    const stop = subscribeWaking(() => seen.push(isWaking()));

    expect(isWaking()).toBe(false);
    await api.get('/health');
    stop();

    expect(seen).toEqual([true, false]);
    expect(isWaking()).toBe(false);
  });

  it('stops at once when the caller cancels', async () => {
    setRetryConfig({ attempts: 5, delayMs: 10_000 });
    const fake = mockFetch(new TypeError('x'), okResponse({}));
    const controller = new AbortController();

    const pending = api.get('/health', controller.signal).catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 10));
    controller.abort();

    expect(await pending).toBeInstanceOf(ApiError);
    expect(fake).toHaveBeenCalledTimes(1);
    expect(isWaking()).toBe(false);
  });

  it('wakeServer calls only the health address and ignores a failure', async () => {
    const fake = mockFetch(new TypeError('x'));

    expect(() => wakeServer()).not.toThrow();

    expect(fake).toHaveBeenCalledTimes(1);
    expect(fake.mock.calls[0][0]).toBe('http://localhost:4000/api/v1/health');
  });
});
