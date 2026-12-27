"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Archive, LockKeyhole, RefreshCw, Send, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { FieldError, FormBanner, applyApiErrors } from "@/components/ui/form";
import { useAuth } from "@/features/auth/auth-context";
import { useTicketCategories, useTicketPriorities } from "@/features/lookups/use-lookups";
import { useApiQuery } from "@/hooks/use-api-query";
import { toApiError } from "@/hooks/use-api-query";
import { createTicket, uploadAttachment } from "@/services/tickets.service";
import { listUsers } from "@/services/users.service";

const schema = z.object({
  title: z.string().trim().min(5, "Add a clear subject (at least 5 characters)").max(200, "Keep the subject under 200 characters"),
  description: z.string().trim().min(20, "Add a little more detail (at least 20 characters)").max(10000),
  category_id: z.number({ error: "Choose a category" }).int().min(1, "Choose a category"),
  priority_id: z.number({ error: "Choose a priority" }).int().min(1, "Choose a priority"),
  requester_id: z.number().int().min(1).optional(),
});
type Values = z.infer<typeof schema>;

const MAX_MB = 5;

export function CreateTicketView() {
  const router = useRouter();
  const { can, user } = useAuth();
  const categories = useTicketCategories();
  const priorities = useTicketPriorities();
  const onBehalf = can("tickets.assign") && can("users.view");
  const people = useApiQuery("create-ticket-users", (s) => listUsers({ per_page: 100, is_active: true }, s), { enabled: onBehalf });
  const [files, setFiles] = useState<File[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const canAttach = can("tickets.attachments");

  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { title: "", description: "" },
  });

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (file.size > MAX_MB * 1024 * 1024) { toast.error(`${file.name} is larger than ${MAX_MB} MB`); continue; }
      next.push(file);
    }
    setFiles(next);
  };

  const onSubmit = async (values: Values) => {
    setBanner(null);
    try {
      const ticket = await createTicket({
        title: values.title,
        description: values.description,
        category_id: values.category_id,
        priority_id: values.priority_id,
        requester_id: onBehalf ? values.requester_id : undefined,
      });
      toast.success(`${ticket.ticket_number} created successfully`);
      // Attachments are separate requests; report any that fail without
      // losing the ticket that was already created.
      for (const file of files) {
        try { await uploadAttachment(ticket.id, file); }
        catch (caught) { toast.error(`${file.name}: ${toApiError(caught).message}`); }
      }
      router.push(`/tickets/${ticket.id}`);
    } catch (caught) {
      setBanner(applyApiErrors(toApiError(caught), setError, ["title", "description", "category_id", "priority_id", "requester_id"]));
    }
  };

  return (
    <PageMotion>
      <PageHeader eyebrow="SERVICE DESK / NEW REQUEST" title="Create Ticket" description="Capture the right context so your team can resolve the request quickly." action={<span className="save-note"><LockKeyhole size={14} /> Your submission is private to the IT team</span>} />
      <form onSubmit={handleSubmit(onSubmit)} className="form-layout" noValidate>
        <FormBanner message={banner} />
        <SectionCard title="Ticket details">
          <div className="form-grid">
            <label className="form-field full">
              <span>Subject <em>*</em></span>
              <input {...register("title")} placeholder="What do you need help with?" autoFocus />
              <FieldError message={errors.title?.message} />
            </label>
            <label className="form-field full">
              <span>Description <em>*</em></span>
              <textarea {...register("description")} rows={6} placeholder="Describe what happened, when it started, and any steps you've already tried." />
              <FieldError message={errors.description?.message} />
            </label>
            <label className="form-field">
              <span>Category <em>*</em></span>
              <select {...register("category_id", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })} defaultValue="">
                <option value="">Select category</option>
                {(categories.data ?? []).filter((c) => c.is_active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <FieldError message={errors.category_id?.message} />
            </label>
            <label className="form-field">
              <span>Priority <em>*</em></span>
              <select {...register("priority_id", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })} defaultValue="">
                <option value="">Select priority</option>
                {(priorities.data ?? []).filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <FieldError message={errors.priority_id?.message} />
            </label>
          </div>
        </SectionCard>
        <SectionCard title="Requester details">
          <div className="form-grid">
            <label className="form-field">
              <span>Requester</span>
              {onBehalf ? (
                <select {...register("requester_id", { setValueAs: (v) => (v === "" ? undefined : Number(v)) })} defaultValue="">
                  <option value="">Myself ({user?.name})</option>
                  {(people.data?.rows ?? []).filter((p) => p.id !== user?.id).map((p) => <option key={p.id} value={p.id}>{p.name} — {p.email}</option>)}
                </select>
              ) : (
                <input value={user?.name ?? ""} readOnly />
              )}
              <FieldError message={errors.requester_id?.message} />
            </label>
            <label className="form-field">
              <span>Department</span>
              <input value={user?.department?.name ?? "Assigned automatically"} readOnly />
              <span className="form-hint">Taken from the requester’s profile.</span>
            </label>
          </div>
        </SectionCard>
        {canAttach && (
          <SectionCard title="Attachments">
            <label className="upload-area">
              <input type="file" multiple onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
              <span className="upload-icon"><Archive size={20} /></span>
              <strong>Drop files here or browse</strong>
              <small>Images, PDF, TXT/LOG, CSV, DOC(X), XLS(X) up to {MAX_MB}MB each</small>
            </label>
            {files.length > 0 && (
              <div className="attachment-list">
                {files.map((file, index) => (
                  <div className="attachment-item" key={`${file.name}-${index}`}>
                    <span>{file.name} <span className="text-muted">({Math.ceil(file.size / 1024)} KB)</span></span>
                    <button type="button" className="row-menu" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, i) => i !== index))}><X size={14} /></button>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        )}
        <div className="form-actions">
          <Button variant="secondary" onClick={() => { reset(); setFiles([]); setBanner(null); }}>Discard</Button>
          <Button type="submit" disabled={isSubmitting} icon={isSubmitting ? <RefreshCw size={16} className="spin" /> : <Send size={16} />}>{isSubmitting ? "Creating..." : "Create ticket"}</Button>
        </div>
      </form>
    </PageMotion>
  );
}
