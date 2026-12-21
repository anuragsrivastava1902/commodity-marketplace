import { useEffect, useState } from 'react';
import { getCommodities, getUnits, type Commodity, type Unit } from '../api/commodities';

interface Data {
  units: Unit[];
  commodities: Commodity[];
}

// Loads all units and commodities (also the switched-off ones, this is for admins). After a save,
// `reload()` asks again WITHOUT hiding what is on the screen.
export function useCommodityData() {
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getUnits(true, controller.signal), getCommodities(true, controller.signal)])
      .then(([units, commodities]) => {
        if (controller.signal.aborted) return;
        setData({ units, commodities });
        setError(null);
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(failure);
      });
    return () => controller.abort();
  }, [attempt]);

  return {
    loading: data === null && error === null,
    // An error is only shown when there is nothing to show yet.
    error: data === null ? error : null,
    units: data?.units ?? [],
    commodities: data?.commodities ?? [],
    reload: () => setAttempt((n) => n + 1),
    retry: () => {
      setError(null);
      setAttempt((n) => n + 1);
    },
  };
}
