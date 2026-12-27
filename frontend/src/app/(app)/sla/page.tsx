import { RequirePermission } from "@/features/auth/require-permission";
import { SlaView } from "@/features/sla/sla-view";

export default function SlaPage() {
  return (
    <RequirePermission anyOf={["sla.view"]}>
      <SlaView />
    </RequirePermission>
  );
}
