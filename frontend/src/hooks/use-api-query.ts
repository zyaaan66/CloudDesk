"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import { ApiError } from "@/lib/api-client";

export function toApiError(caught: unknown): ApiError {
  return caught instanceof ApiError
    ? caught
    : new ApiError({ status: 0, message: "An unexpected error occurred." });
}

interface Settled {
  key: string;
  error: ApiError | null;
}

export interface QueryResult<T> {
  /** Last successfully loaded data (kept while a refresh is in flight). */
  data: T | undefined;
  /** Error of the current request, if it failed. */
  error: ApiError | null;
  /** First load: nothing to show yet. */
  loading: boolean;
  /** A (re)load is in flight; stale data may still be on screen. */
  fetching: boolean;
  reload: () => void;
}

/**
 * Loads data and exposes it as a small state machine.
 *
 * `key` must change whenever the request changes (filters, page, ids). The
 * result is tagged with the key that produced it, so a newer request never
 * shows an older answer as final and no state is reset inside the effect.
 */
export function useApiQuery<T>(
  key: string,
  fetcher: (signal: AbortSignal) => Promise<T>,
  options: { enabled?: boolean } = {},
): QueryResult<T> {
  const enabled = options.enabled ?? true;
  const [reloads, setReloads] = useState(0);
  const [data, setData] = useState<T | undefined>(undefined);
  const [settled, setSettled] = useState<Settled | null>(null);
  const effectiveKey = `${key}#${reloads}`;
  const run = useEffectEvent(fetcher);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    run(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setSettled({ key: effectiveKey, error: null });
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setSettled({ key: effectiveKey, error: toApiError(caught) });
      });
    return () => controller.abort();
  }, [effectiveKey, enabled]);

  const reload = useCallback(() => setReloads((value) => value + 1), []);
  const current = settled?.key === effectiveKey;

  return {
    data,
    error: current ? settled.error : null,
    loading: enabled && data === undefined && !current,
    fetching: enabled && !current,
    reload,
  };
}
