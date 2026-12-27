import { RequirePermission } from "@/features/auth/require-permission";
import { SettingsView } from "@/features/settings/settings-view";

export default function SettingsPage() {
  return (
    <RequirePermission anyOf={["settings.view", "categories.manage"]}>
      <SettingsView />
    </RequirePermission>
  );
}
