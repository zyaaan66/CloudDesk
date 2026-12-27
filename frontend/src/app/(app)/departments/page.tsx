import { RequirePermission } from "@/features/auth/require-permission";
import { DepartmentsView } from "@/features/departments/departments-view";

export default function Page() {
  return (
    <RequirePermission anyOf={["departments.view"]}>
      <DepartmentsView />
    </RequirePermission>
  );
}
