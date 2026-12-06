import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, api } from './client';
import { cacheGet, cacheSet } from '../state/storage';

export interface QueryState<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  refreshing: boolean;
  /** data shown comes from the offline cache */
  stale: boolean;
  reload: (opts?: { silent?: boolean }) => Promise<void>;
  setData: (updater: (prev: T | null) => T | null) => void;
}

/** Tiny GET hook. With `cacheKey` the last good response is persisted and shown when offline. */
export function useApiQuery<T>(path: string | null, opts?: { cacheKey?: string }): QueryState<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(!!path);
  const [refreshing, setRefreshing] = useState(false);
  const [stale, setStale] = useState(false);
  const cacheKey = opts?.cacheKey;
  const hasData = useRef(false);
  const seq = useRef(0);

  const reload = useCallback(
    async (o?: { silent?: boolean }) => {
      if (!path) return;
      const my = ++seq.current;
      if (hasData.current && !o?.silent) setRefreshing(true);
      try {
        const res = await api.get<T>(path);
        if (my !== seq.current) return;
        hasData.current = true;
        setDataState(res);
        setError(null);
        setStale(false);
        if (cacheKey) cacheSet(cacheKey, { savedAt: new Date().toISOString(), data: res });
      } catch (e) {
        if (my !== seq.current) return;
        if (cacheKey && e instanceof ApiError && e.isNetwork && !hasData.current) {
          const cached = await cacheGet<{ savedAt: string; data: T }>(cacheKey);
          if (cached) {
            hasData.current = true;
            setDataState(cached.data);
            setStale(true);
          }
        }
        setError(e);
      } finally {
        if (my === seq.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [path, cacheKey],
  );

  useEffect(() => {
    hasData.current = false;
    setLoading(!!path);
    reload();
  }, [reload, path]);

  const setData = useCallback((u: (prev: T | null) => T | null) => setDataState(prev => u(prev)), []);

  return { data, error, loading, refreshing, stale, reload, setData };
}
