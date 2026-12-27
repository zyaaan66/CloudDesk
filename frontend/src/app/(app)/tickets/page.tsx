import { RequirePermission } from "@/features/auth/require-permission";
import { TicketsListView } from "@/features/tickets/tickets-list-view";

export default function TicketsPage() {
  return (
    <RequirePermission anyOf={["tickets.view"]}>
      <TicketsListView />
    </RequirePermission>
  );
}
