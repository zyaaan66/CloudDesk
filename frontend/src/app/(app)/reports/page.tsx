import { RequirePermission } from "@/features/auth/require-permission";
import { ReportsView } from "@/features/reports/reports-view";

export default function ReportsPage() {
  return (
    <RequirePermission anyOf={["reports.view"]}>
      <ReportsView />
    </RequirePermission>
  );
}
