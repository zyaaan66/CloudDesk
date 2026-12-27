"use client";

import type { ReactNode } from "react";
import { ForbiddenState } from "@/components/ui/feedback";
import { useAuth } from "./auth-context";

/**
 * Page-level access check (UX only; the backend enforces the real rule).
 * Shows an access-denied panel instead of redirecting, so it can never loop.
 */
export function RequirePermission({
  anyOf,
  children,
}: {
  anyOf: string[];
  children: ReactNode;
}) {
  const { canAny } = useAuth();
  if (!canAny(...anyOf)) {
    return (
      <div className="page-content">
        <div className="card">
          <ForbiddenState />
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
