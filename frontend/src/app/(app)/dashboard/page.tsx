import { RequirePermission } from "@/features/auth/require-permission";
import { DashboardView } from "@/features/dashboard/dashboard-view";

export default function DashboardPage() {
  return (
    <RequirePermission anyOf={["dashboard.view"]}>
      <DashboardView />
    </RequirePermission>
  );
}
