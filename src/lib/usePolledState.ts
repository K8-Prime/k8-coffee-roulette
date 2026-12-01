import { useCallback, useEffect, useState } from 'react';
import { fetchState, friendlyError } from './api';
import type { StateResponse } from '../shared/types';

/** Polls GET /api/state every 3 s, paused while the tab is hidden. */
export function usePolledState(deviceId: string | null, roundId: string | null) {
  const [state, setState] = useState<StateResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const load = async () => {
      if (inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const next = await fetchState(deviceId, roundId);
        if (!cancelled) {
          setState(next);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(friendlyError(e));
      } finally {
        inFlight = false;
      }
    };
    void load();
    const timer = window.setInterval(load, 3000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [deviceId, roundId, tick]);

  const retry = useCallback(() => setTick((t) => t + 1), []);
  return { state, setState, error, retry };
}
