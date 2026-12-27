import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { FieldError } from "@/components/ui/form";
import { cx } from "@/lib/format";

interface Base { label: string; error?: string; hint?: string; required?: boolean; full?: boolean }

export function TextField({ label, error, hint, required, full, ...rest }: Base & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={cx("form-field", full && "full")}>
      <span>{label} {required && <em>*</em>}</span>
      <input aria-invalid={!!error} {...rest} />
      {hint && !error && <span className="form-hint">{hint}</span>}
      <FieldError message={error} />
    </label>
  );
}

export function TextAreaField({ label, error, hint, required, full, ...rest }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className={cx("form-field", full && "full")}>
      <span>{label} {required && <em>*</em>}</span>
      <textarea aria-invalid={!!error} {...rest} />
      {hint && !error && <span className="form-hint">{hint}</span>}
      <FieldError message={error} />
    </label>
  );
}

export function SelectField({ label, error, hint, required, full, children, ...rest }: Base & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return (
    <label className={cx("form-field", full && "full")}>
      <span>{label} {required && <em>*</em>}</span>
      <select aria-invalid={!!error} {...rest}>{children}</select>
      {hint && !error && <span className="form-hint">{hint}</span>}
      <FieldError message={error} />
    </label>
  );
}
