import { RequirePermission } from "@/features/auth/require-permission";
import { UsersView } from "@/features/users/users-view";

export default function Page() {
  return (
    <RequirePermission anyOf={["users.view"]}>
      <UsersView />
    </RequirePermission>
  );
}
