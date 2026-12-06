import { useCallback, useEffect, useRef, useState } from 'react';

/** Load-on-mount + reload with error state. Ignores results of stale calls. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const callId = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stableFn = useCallback(fn, deps);

  const run = useCallback(
    async (mode: 'load' | 'refresh' = 'load') => {
      const id = ++callId.current;
      if (mode === 'refresh') setRefreshing(true);
      else setLoading(true);
      try {
        const res = await stableFn();
        if (id === callId.current) {
          setData(res);
          setError(null);
        }
      } catch (e) {
        if (id === callId.current) setError(e);
      } finally {
        if (id === callId.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [stableFn],
  );

  useEffect(() => {
    run('load');
  }, [run]);

  return { data, setData, error, loading, refreshing, reload: () => run('load'), refresh: () => run('refresh') };
}

/** Guards against double taps / repeated submissions (spec §23). */
export function useBusy() {
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const ref = useRef<Record<string, boolean>>({});
  const runBusy = useCallback(async <T,>(key: string, fn: () => Promise<T>): Promise<T | undefined> => {
    if (ref.current[key]) return undefined;
    ref.current[key] = true;
    setBusy(b => ({ ...b, [key]: true }));
    try {
      return await fn();
    } finally {
      ref.current[key] = false;
      setBusy(b => ({ ...b, [key]: false }));
    }
  }, []);
  return { busy, runBusy };
}
