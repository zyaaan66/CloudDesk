import { RequirePermission } from "@/features/auth/require-permission";
import { RolesView } from "@/features/roles/roles-view";

export default function Page() {
  return (
    <RequirePermission anyOf={["roles.view"]}>
      <RolesView />
    </RequirePermission>
  );
}
