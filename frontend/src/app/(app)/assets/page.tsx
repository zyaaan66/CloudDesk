import { RequirePermission } from "@/features/auth/require-permission";
import { AssetsView } from "@/features/assets/assets-view";

export default function AssetsPage() {
  return (
    <RequirePermission anyOf={["assets.view", "assets.view_own"]}>
      <AssetsView />
    </RequirePermission>
  );
}
