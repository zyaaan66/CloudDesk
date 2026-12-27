"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FieldError, FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useTicketCategories, useTicketPriorities } from "@/features/lookups/use-lookups";
import { toApiError } from "@/hooks/use-api-query";
import { updateTicket } from "@/services/tickets.service";
import type { TicketDetail } from "@/types/domain";

/** Asks for one piece of text (resolution summary, reason) before an action. */
export function TextPromptDialog({
  open,
  title,
  label,
  placeholder,
  confirmLabel,
  required = true,
  maxLength = 1000,
  pending,
  onSubmit,
  onClose,
}: {
  open: boolean;
  title: string;
  label: string;
  placeholder?: string;
  confirmLabel: string;
  required?: boolean;
  maxLength?: number;
  pending: boolean;
  onSubmit: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const invalid = required && text.trim().length === 0;

  const close = () => { setText(""); setTouched(false); onClose(); };
  const submit = () => {
    setTouched(true);
    if (invalid) return;
    onSubmit(text.trim());
  };

  return (
    <Modal open={open} title={title} onClose={close}>
      <div className="modal-body">
        <label className="form-field">
          <span>{label} {required && <em>*</em>}</span>
          <textarea rows={4} maxLength={maxLength} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} />
          {touched && invalid && <FieldError message="This field is required." />}
        </label>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={close} disabled={pending}>Cancel</Button>
        <Button onClick={submit} disabled={pending}>{pending ? "Working…" : confirmLabel}</Button>
      </div>
    </Modal>
  );
}

/** Edit title, description, category and priority (PUT /tickets/:id). */
export function EditTicketDialog({
  ticket,
  open,
  onClose,
  onSaved,
}: {
  ticket: TicketDetail;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const categories = useTicketCategories();
  const priorities = useTicketPriorities();
  const [title, setTitle] = useState(ticket.title);
  const [description, setDescription] = useState(ticket.description);
  const [categoryId, setCategoryId] = useState(ticket.category.id);
  const [priorityId, setPriorityId] = useState(ticket.priority.id);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const save = async () => {
    const next: Record<string, string> = {};
    if (title.trim().length < 5) next.title = "Add a clear subject (at least 5 characters)";
    if (description.trim().length < 20) next.description = "Add a little more detail (at least 20 characters)";
    setErrors(next);
    if (Object.keys(next).length) return;
    setPending(true);
    setBanner(null);
    try {
      await updateTicket(ticket.id, { title: title.trim(), description: description.trim(), category_id: categoryId, priority_id: priorityId });
      onSaved();
      onClose();
    } catch (caught) {
      const error = toApiError(caught);
      if (error.errors) {
        setErrors(Object.fromEntries(Object.entries(error.errors).map(([k, v]) => [k, v[0]])));
      } else setBanner(error.message);
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal open={open} title="Edit ticket" onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={banner} />
        <label className="form-field"><span>Subject <em>*</em></span><input value={title} onChange={(e) => setTitle(e.target.value)} /><FieldError message={errors.title} /></label>
        <label className="form-field"><span>Description <em>*</em></span><textarea rows={6} value={description} onChange={(e) => setDescription(e.target.value)} /><FieldError message={errors.description} /></label>
        <div className="form-grid" style={{ padding: 0 }}>
          <label className="form-field"><span>Category</span>
            <select value={categoryId} onChange={(e) => setCategoryId(Number(e.target.value))}>
              {(categories.data ?? []).filter((c) => c.is_active || c.id === ticket.category.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select><FieldError message={errors.category_id} /></label>
          <label className="form-field"><span>Priority</span>
            <select value={priorityId} onChange={(e) => setPriorityId(Number(e.target.value))}>
              {(priorities.data ?? []).filter((p) => p.is_active || p.id === ticket.priority.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select><FieldError message={errors.priority_id} /></label>
        </div>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>
      </div>
    </Modal>
  );
}
