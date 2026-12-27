"use client";

import { Send } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { useAuth, useCurrentUser } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { formatDateTime } from "@/lib/format";
import { addComment, listComments } from "@/services/tickets.service";

export function TicketConversation({
  ticketId,
  canComment,
  onChanged,
}: {
  ticketId: number;
  canComment: boolean;
  onChanged: () => void;
}) {
  const user = useCurrentUser();
  const { can } = useAuth();
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const query = useApiQuery(`ticket-comments:${ticketId}`, (s) => listComments(ticketId, s));

  const send = useMutation(
    () => addComment(ticketId, { body: body.trim(), visibility: internal ? "internal" : "public" }),
    {
      successMessage: "Comment added",
      onSuccess: () => { setBody(""); query.reload(); onChanged(); },
    },
  );

  return (
    <SectionCard title="Conversation">
      {query.error ? <ErrorState error={query.error} onRetry={query.reload} /> : !query.data ? <TableSkeleton rows={2} /> : (
        <div className="comment-list">
          {query.data.length === 0 && <EmptyState icon={Send} title="No replies yet" description="Be the first to add an update to this ticket." />}
          {query.data.map((item) => (
            <div className="comment" key={item.id}>
              <Avatar name={item.author.name} seed={item.author.id} />
              <div>
                <div className="comment-heading">
                  <strong>{item.author.name}{item.visibility === "internal" && <span className="badge neutral" style={{ marginLeft: 6 }}>Internal note</span>}</strong>
                  <span>{formatDateTime(item.created_at)}</span>
                </div>
                <p className="pre-wrap">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      {canComment && (
        <div className="comment-box">
          <Avatar name={user.name} seed={user.id} />
          <div>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder={internal ? "Write an internal note (not visible to the requester)..." : "Write a reply..."} rows={3} maxLength={10000} aria-label="Reply" />
            <div className="comment-actions">
              {can("tickets.comment_internal") ? (
                <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 9, color: "#8fa098" }}>
                  <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} /> Internal note
                </label>
              ) : <span />}
              <Button disabled={!body.trim() || send.pending} onClick={() => void send.run()} icon={<Send size={14} />}>{send.pending ? "Sending…" : "Add comment"}</Button>
            </div>
          </div>
        </div>
      )}
    </SectionCard>
  );
}
