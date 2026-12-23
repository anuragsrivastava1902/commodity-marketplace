import { describe, expect, it, vi } from 'vitest';
import { retry } from './retry';

const noWait = () => Promise.resolve();

describe('retry', () => {
  it('returns at once when the first try works', async () => {
    const action = vi.fn().mockResolvedValue('ok');
    await expect(retry(action, { attempts: 5, delayMs: 10, sleep: noWait })).resolves.toBe('ok');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failure and returns the first good result', async () => {
    const action = vi.fn().mockRejectedValueOnce(new Error('asleep')).mockResolvedValue('ok');
    const onRetry = vi.fn();
    await expect(retry(action, { attempts: 5, delayMs: 10, onRetry, sleep: noWait })).resolves.toBe(
      'ok',
    );
    expect(action).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onRetry.mock.calls[0]?.[1]).toBe(1);
  });

  it('stops after the last try and throws the last error', async () => {
    const action = vi.fn().mockRejectedValue(new Error('down'));
    await expect(retry(action, { attempts: 3, delayMs: 10, sleep: noWait })).rejects.toThrow(
      'down',
    );
    expect(action).toHaveBeenCalledTimes(3);
  });

  it('waits the given time between tries, but not after the last one', async () => {
    const sleep = vi.fn().mockResolvedValue(undefined);
    const action = vi.fn().mockRejectedValue(new Error('down'));
    await expect(retry(action, { attempts: 3, delayMs: 250, sleep })).rejects.toThrow();
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(250);
  });

  it('always tries at least once', async () => {
    const action = vi.fn().mockResolvedValue(1);
    await retry(action, { attempts: 0, delayMs: 1, sleep: noWait });
    expect(action).toHaveBeenCalledTimes(1);
  });
});
