"use client";

import { use } from "react";
import { RequirePermission } from "@/features/auth/require-permission";
import { EmptyState } from "@/components/ui/feedback";
import { Ticket } from "lucide-react";
import { TicketDetailView } from "@/features/tickets/ticket-detail-view";

export default function TicketDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const numeric = Number(id);
  return (
    <RequirePermission anyOf={["tickets.view"]}>
      {Number.isInteger(numeric) && numeric > 0 ? (
        <TicketDetailView id={numeric} />
      ) : (
        <div className="card"><EmptyState icon={Ticket} title="Ticket not found" description="The ticket address is not valid." /></div>
      )}
    </RequirePermission>
  );
}
