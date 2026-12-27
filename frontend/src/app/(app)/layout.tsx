import { Suspense, type ReactNode } from "react";
import { PageSkeleton } from "@/components/ui/feedback";
import { AuthGate } from "@/features/shell/auth-gate";
import { AppShell } from "@/features/shell/app-shell";

// Every route in this group needs a signed-in user. The gate restores the
// session from the cookie (GET /auth/me) before anything is rendered. Hooks
// that read the URL (usePathname/useSearchParams) must sit inside Suspense.
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AuthGate>
        <AppShell>
          <Suspense fallback={<PageSkeleton />}>{children}</Suspense>
        </AppShell>
      </AuthGate>
    </Suspense>
  );
}
