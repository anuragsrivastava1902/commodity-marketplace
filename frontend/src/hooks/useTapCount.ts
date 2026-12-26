import { useEffect, useState } from 'react';
import { getTapCount, type TapSource } from '../api/contactTaps';

// The number of times my phone number was tapped on one of my pages. null while loading, and
// null for good when it cannot be loaded (the page then simply shows nothing).
export function useTapCount(type: TapSource, id: string | undefined): number | null {
  const [state, setState] = useState<{ key: string; count: number } | null>(null);
  const key = `${type}|${id ?? ''}`;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    getTapCount({ type, id }, controller.signal)
      .then((count) => {
        if (!controller.signal.aborted) setState({ key, count });
      })
      .catch(() => {});
    return () => controller.abort();
  }, [type, id, key]);

  return state?.key === key ? state.count : null;
}
