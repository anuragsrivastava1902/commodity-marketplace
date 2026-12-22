import { useEffect, useState } from 'react';

// Loads something for a part of the Home page. While it loads, and when it fails, the answer
// is null: that part of the page is simply not shown (the page never breaks for it).
export function useQuiet<T>(load: (signal: AbortSignal) => Promise<T>): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((found) => {
        if (!controller.signal.aborted) setValue(found);
      })
      .catch(() => undefined);
    return () => controller.abort();
    // The load functions only use the API, so they are loaded once when the part is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return value;
}
