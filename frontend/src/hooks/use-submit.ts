"use client";

import { useCallback, useState } from "react";
import { toApiError } from "@/hooks/use-api-query";

/**
 * Submit helper for dialogs: tracks pending state and turns a 422 response
 * into per-field messages plus an optional general message.
 */
export function useSubmit() {
  const [pending, setPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const clear = useCallback(() => { setFieldErrors({}); setMessage(null); }, []);

  const submit = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setPending(true);
    setFieldErrors({});
    setMessage(null);
    try {
      await action();
      return true;
    } catch (caught) {
      const error = toApiError(caught);
      if (error.errors) {
        setFieldErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0] ?? error.message])));
      } else {
        setMessage(error.message);
      }
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  return { pending, fieldErrors, message, submit, clear, setFieldErrors };
}
