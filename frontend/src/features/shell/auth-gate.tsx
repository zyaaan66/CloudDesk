"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { ErrorState } from "@/components/ui/feedback";
import { Skeleton } from "@/components/ui/feedback";
import { useAuth } from "@/features/auth/auth-context";
import { ApiError } from "@/lib/api-client";

/** Only the path inside this app may be used as a post-login destination. */
export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  if (value.startsWith("/login")) return null;
  return value;
}

/**
 * Protects every screen of the dashboard layout.
 *  - loading: neutral skeleton, nothing is redirected yet
 *  - API unreachable: error panel with retry (no redirect, so no loop)
 *  - signed out / expired: one redirect to /login, remembering where to return
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state, retry } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (state.status !== "unauthenticated") return;
    if (state.reason === "expired") toast.error("Your session has expired. Please sign in again.");
    const next = safeNextPath(pathname + window.location.search);
    router.replace(next && state.reason !== "signed_out" ? `/login?next=${encodeURIComponent(next)}` : "/login");
  }, [state, pathname, router]);

  if (state.status === "authenticated") return <>{children}</>;

  if (state.status === "error") {
    return (
      <div className="gate-screen">
        <div className="card" style={{ maxWidth: 420 }}>
          <ErrorState error={new ApiError({ status: 0, message: state.message })} onRetry={retry} />
        </div>
      </div>
    );
  }

  return (
    <div className="gate-screen" aria-busy="true" aria-label="Loading">
      <div className="gate-box">
        <Skeleton style={{ width: 44, height: 44, borderRadius: 12 }} />
        <Skeleton style={{ width: 160, height: 12 }} />
        <Skeleton style={{ width: 110, height: 10 }} />
      </div>
    </div>
  );
}
