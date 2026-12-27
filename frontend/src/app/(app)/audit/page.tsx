import { RequirePermission } from "@/features/auth/require-permission";
import { AuditView } from "@/features/audit/audit-view";

export default function AuditPage() {
  return (
    <RequirePermission anyOf={["audit_logs.view"]}>
      <AuditView />
    </RequirePermission>
  );
}
