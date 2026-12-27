import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import type { ApiError } from "@/lib/api-client";
import { AlertCircle } from "lucide-react";

export function FieldError({ message }: { message?: string }) {
  return message ? <span className="field-error" role="alert">{message}</span> : null;
}

export function FormBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="form-banner" role="alert">
      <AlertCircle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
      <span>{message}</span>
    </div>
  );
}

/**
 * Maps a 422 response ({ errors: { field: [messages] } }) onto form fields.
 * Returns a general message for anything that is not a field error.
 */
export function applyApiErrors<T extends FieldValues>(
  error: ApiError,
  setError: UseFormSetError<T>,
  known: ReadonlyArray<string>,
): string | null {
  if (!error.errors) return error.message;
  let general: string | null = null;
  for (const [field, messages] of Object.entries(error.errors)) {
    if (known.includes(field)) {
      setError(field as Path<T>, { type: "server", message: messages[0] });
    } else {
      general = messages[0] ?? error.message;
    }
  }
  return general;
}
