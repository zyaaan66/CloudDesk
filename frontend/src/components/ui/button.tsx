import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "@/lib/format";

type Variant = "primary" | "secondary" | "ghost" | "danger";

interface ButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  variant?: Variant;
  icon?: ReactNode;
  type?: "button" | "submit";
}

export function Button({
  children,
  variant = "primary",
  className,
  icon,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cx("button", `button-${variant}`, className)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}
