// Tries an action again if it fails, a limited number of times. Never loops forever.
// Used at start-up: a sleeping cloud database may need a few seconds to wake up.

export interface RetryOptions {
  attempts: number; // how many tries in total (at least 1)
  delayMs: number; // wait between two tries
  onRetry?: (error: unknown, attempt: number) => void;
  sleep?: (ms: number) => Promise<void>; // only replaced in tests
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function retry<T>(action: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { attempts, delayMs, onRetry, sleep = realSleep } = options;
  const total = Math.max(1, Math.floor(attempts));
  for (let attempt = 1; ; attempt++) {
    try {
      return await action();
    } catch (error) {
      if (attempt >= total) throw error;
      onRetry?.(error, attempt);
      await sleep(delayMs);
    }
  }
}
