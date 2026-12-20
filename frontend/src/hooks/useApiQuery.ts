import { useCallback, useEffect, useRef, useState } from 'react';

type State<T> =
  { status: 'loading' } | { status: 'success'; data: T } | { status: 'error'; error: unknown };

// Loads data from the API when the screen opens.
// Returns the state (loading, success or error) and a `retry` function.
export function useApiQuery<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // Always use the latest `load` without restarting the request on every render.
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();

    loadRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'success', data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', error });
      });

    // Leaving the screen (or retrying) cancels the request that is still running.
    return () => controller.abort();
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
