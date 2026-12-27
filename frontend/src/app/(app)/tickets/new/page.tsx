import { RequirePermission } from "@/features/auth/require-permission";
import { CreateTicketView } from "@/features/tickets/create-ticket-view";

export default function NewTicketPage() {
  return (
    <RequirePermission anyOf={["tickets.create"]}>
      <CreateTicketView />
    </RequirePermission>
  );
}
