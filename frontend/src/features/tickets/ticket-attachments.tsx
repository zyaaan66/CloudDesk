"use client";

import { Download, Paperclip, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/modal";
import { toApiError, useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { apiDownload } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import {
  attachmentDownloadPath,
  deleteAttachment,
  listAttachments,
  uploadAttachment,
} from "@/services/tickets.service";
import type { TicketAttachment } from "@/types/domain";

const size = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1048576).toFixed(1)} MB`);

export function TicketAttachments({ ticketId, canModify }: { ticketId: number; canModify: boolean }) {
  const query = useApiQuery(`ticket-attachments:${ticketId}`, (s) => listAttachments(ticketId, s));
  const input = useRef<HTMLInputElement>(null);
  const [removing, setRemoving] = useState<TicketAttachment | null>(null);

  const upload = useMutation((file: File) => uploadAttachment(ticketId, file), { successMessage: "Attachment uploaded", onSuccess: query.reload });
  const remove = useMutation((id: number) => deleteAttachment(ticketId, id), {
    successMessage: "Attachment removed",
    onSuccess: () => { setRemoving(null); query.reload(); },
  });

  const download = async (item: TicketAttachment) => {
    try {
      const { blob } = await apiDownload(attachmentDownloadPath(ticketId, item.id));
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = item.original_name;
      link.click();
      URL.revokeObjectURL(url);
    } catch (caught) {
      toast.error(toApiError(caught).message);
    }
  };

  return (
    <SectionCard
      title="Attachments"
      action={canModify ? (
        <>
          <input ref={input} type="file" className="sr-only" aria-label="Upload attachment" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload.run(f); }} />
          <Button variant="secondary" className="button-sm" icon={<Paperclip size={14} />} disabled={upload.pending} onClick={() => input.current?.click()}>{upload.pending ? "Uploading…" : "Upload"}</Button>
        </>
      ) : undefined}
    >
      {query.error ? <ErrorState error={query.error} onRetry={query.reload} /> : !query.data ? <TableSkeleton rows={2} /> : query.data.length === 0 ? (
        <EmptyState icon={Paperclip} title="No attachments" description="Files added to this ticket will appear here." />
      ) : (
        <div className="attachment-list" style={{ paddingTop: 14 }}>
          {query.data.map((item) => (
            <div className="attachment-item" key={item.id}>
              <span><strong>{item.original_name}</strong> <span className="text-muted">· {size(item.file_size)} · {item.uploaded_by.name} · {formatDateTime(item.created_at)}</span></span>
              <span style={{ display: "flex", gap: 4 }}>
                <button className="row-menu" aria-label={`Download ${item.original_name}`} onClick={() => void download(item)}><Download size={15} /></button>
                {canModify && <button className="row-menu" aria-label={`Delete ${item.original_name}`} onClick={() => setRemoving(item)}><Trash2 size={15} /></button>}
              </span>
            </div>
          ))}
        </div>
      )}
      <ConfirmDialog open={!!removing} danger title="Delete attachment" description={`Delete “${removing?.original_name ?? ""}” from this ticket?`} confirmLabel="Delete" pending={remove.pending} onClose={() => setRemoving(null)} onConfirm={() => removing && void remove.run(removing.id)} />
    </SectionCard>
  );
}
