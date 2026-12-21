import { useEffect, useState } from 'react';
import { getMyOrganisation, type Organisation } from '../api/organisations';

type Result =
  | { key: number; status: 'ok'; organisation: Organisation | null }
  | { key: number; status: 'error'; error: unknown };

// Loads my business (or null). It is loaded only by the pages that need it, so a person who only
// wants to buy never causes this request.
export function useMyOrganisation() {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getMyOrganisation(controller.signal)
      .then((organisation) => {
        if (!controller.signal.aborted) setResult({ key: attempt, status: 'ok', organisation });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setResult({ key: attempt, status: 'error', error });
      });
    return () => controller.abort();
  }, [attempt]);

  const current = result?.key === attempt ? result : null;

  return {
    loading: current === null,
    error: current?.status === 'error' ? current.error : null,
    organisation: current?.status === 'ok' ? current.organisation : null,
    reload: () => setAttempt((n) => n + 1),
    // After a save, show the new answer at once (no new request).
    setOrganisation: (organisation: Organisation | null) =>
      setResult({ key: attempt, status: 'ok', organisation }),
  };
}
