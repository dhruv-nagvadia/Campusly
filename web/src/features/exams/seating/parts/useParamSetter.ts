import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';

/** Changes some query parameters at once (`null` or an empty string removes one) without adding a history step. */
export function useParamSetter(): [URLSearchParams, (changes: Record<string, string | null>, replace?: boolean) => void] {
  const [params, setParams] = useSearchParams();
  const setParam = useCallback(
    (changes: Record<string, string | null>, replace = true) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === null || v === '') next.delete(k);
            else next.set(k, v);
          }
          return next;
        },
        { replace },
      ),
    [setParams],
  );
  return [params, setParam];
}
