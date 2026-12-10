import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from '../api/client';

export interface ApiState<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** Re-fetches. `silent` keeps the current data on screen (no skeleton). */
  reload: (options?: { silent?: boolean }) => Promise<void>;
  setData: (updater: T | null | ((prev: T | null) => T | null)) => void;
}

/**
 * Fetches data with `fetcher` whenever `deps` change. Out-of-order responses
 * are ignored so fast filter changes never show stale results.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[]): ApiState<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const reload = useCallback(async (options?: { silent?: boolean }) => {
    const current = ++requestId.current;
    if (!options?.silent) setLoading(true);
    try {
      const result = await fetcherRef.current();
      if (current !== requestId.current) return;
      setDataState(result);
      setError(null);
    } catch (err) {
      if (current !== requestId.current) return;
      if (!options?.silent) setError(errorMessage(err));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const setData = useCallback((updater: T | null | ((prev: T | null) => T | null)) => {
    setDataState((prev) =>
      typeof updater === 'function' ? (updater as (p: T | null) => T | null)(prev) : updater,
    );
  }, []);

  return { data, error, loading, reload, setData };
}

/** Calls `fn` at most once per `wait` ms, trailing edge (for SSE bursts). */
export function useDebouncedCallback(fn: () => void, wait: number): () => void {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => fnRef.current(), wait);
  }, [wait]);
}

export function useDebouncedValue<T>(value: T, wait = 350): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), wait);
    return () => window.clearTimeout(t);
  }, [value, wait]);
  return debounced;
}
