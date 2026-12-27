import { RequirePermission } from "@/features/auth/require-permission";
import { KnowledgeView } from "@/features/knowledge/knowledge-view";

export default function KnowledgePage() {
  return (
    <RequirePermission anyOf={["knowledge.view"]}>
      <KnowledgeView />
    </RequirePermission>
  );
}
