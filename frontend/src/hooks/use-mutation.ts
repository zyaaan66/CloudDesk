"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { ApiError } from "@/lib/api-client";
import { toApiError } from "@/hooks/use-api-query";

export type MutationOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; error: ApiError };

interface MutationOptions<T> {
  successMessage?: string | ((data: T) => string);
  /** Runs after success, typically to refresh the data on screen. */
  onSuccess?: (data: T) => void | Promise<void>;
  /** Forms show field errors themselves and skip the error toast. */
  toastError?: boolean;
}

/**
 * Wraps one API write: pending flag, success/error toast, and a typed result
 * so callers can map validation errors (422) back onto form fields.
 */
export function useMutation<Args extends unknown[], T>(
  mutation: (...args: Args) => Promise<T>,
  options: MutationOptions<T> = {},
) {
  const [pending, setPending] = useState(false);
  const latest = useRef({ mutation, options });

  useEffect(() => {
    latest.current = { mutation, options };
  });

  const run = useCallback(
    async (...args: Args): Promise<MutationOutcome<T>> => {
      const { mutation: fn, options: opts } = latest.current;
      setPending(true);
      try {
        const data = await fn(...args);
        if (opts.successMessage) {
          toast.success(
            typeof opts.successMessage === "function"
              ? opts.successMessage(data)
              : opts.successMessage,
          );
        }
        await opts.onSuccess?.(data);
        return { ok: true, data };
      } catch (caught) {
        const error = toApiError(caught);
        // 401 is handled once by the auth provider (redirect to /login).
        if (opts.toastError !== false && error.status !== 401) {
          toast.error(error.message);
        }
        return { ok: false, error };
      } finally {
        setPending(false);
      }
    },
    [],
  );

  return { run, pending };
}
