import { RequirePermission } from "@/features/auth/require-permission";
import { TechniciansView } from "@/features/technicians/technicians-view";

export default function TechniciansPage() {
  return (
    <RequirePermission anyOf={["users.view"]}>
      <TechniciansView />
    </RequirePermission>
  );
}
