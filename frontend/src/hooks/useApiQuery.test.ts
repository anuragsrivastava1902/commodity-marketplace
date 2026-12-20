import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useApiQuery } from './useApiQuery';

describe('useApiQuery', () => {
  it('goes from loading to success with the data', async () => {
    const { result } = renderHook(() => useApiQuery(() => Promise.resolve('hello')));

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current).toMatchObject({ status: 'success', data: 'hello' });
  });

  it('goes to error when the call fails, and retry loads again', async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce('ok');
    const { result } = renderHook(() => useApiQuery(load));

    await waitFor(() => expect(result.current.status).toBe('error'));

    act(() => result.current.retry());
    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('cancels the running request when the screen is closed', () => {
    let signal: AbortSignal | undefined;
    const load = (s: AbortSignal) => {
      signal = s;
      return new Promise<string>(() => {});
    };
    const { unmount } = renderHook(() => useApiQuery(load));

    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});
