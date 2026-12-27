"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TextField } from "@/components/forms/fields";
import { useSubmit } from "@/hooks/use-submit";
import { PRIORITY_LABEL } from "@/lib/mappers";
import { updateSlaPolicy } from "@/services/sla.service";
import type { SlaPolicy } from "@/types/domain";

/** Edits the targets of a policy (minutes of business time). */
export function SlaPolicyDialog({ policy, onClose, onSaved }: { policy: SlaPolicy; onClose: () => void; onSaved: () => void }) {
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [name, setName] = useState(policy.name);
  const [rows, setRows] = useState(policy.priorities.map((p) => ({ id: p.priority_id, label: PRIORITY_LABEL[p.priority.code], response: String(p.response_target_minutes), resolution: String(p.resolution_target_minutes) })));

  const setRow = (index: number, key: "response" | "resolution", value: string) => setRows((r) => r.map((row, i) => (i === index ? { ...row, [key]: value } : row)));

  const save = async () => {
    const local: Record<string, string> = {};
    if (!name.trim()) local.name = "Enter a policy name";
    rows.forEach((r, i) => {
      for (const key of ["response", "resolution"] as const) {
        const n = Number(r[key]);
        if (!Number.isInteger(n) || n < 1 || n > 525600) local[`${key}_${i}`] = "Whole minutes, 1–525600";
      }
      if (Number(r.resolution) < Number(r.response)) local[`resolution_${i}`] = "Resolution must not be shorter than response";
    });
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const ok = await submit(() => updateSlaPolicy(policy.id, {
      business_calendar_id: policy.business_calendar_id,
      name: name.trim(),
      description: policy.description ?? undefined,
      is_active: policy.is_active,
      is_default: policy.is_default,
      priorities: rows.map((r) => ({ priority_id: r.id, response_target_minutes: Number(r.response), resolution_target_minutes: Number(r.resolution) })),
    }));
    if (ok) { toast.success("SLA policy updated. New targets apply to new tickets."); onSaved(); onClose(); }
  };

  return (
    <Modal open title={`Edit ${policy.name}`} onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <TextField label="Policy name" required value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} />
        <p className="form-hint" style={{ margin: 0 }}>Targets are business minutes on the policy’s calendar. Deadlines are calculated by the server.</p>
        {rows.map((r, i) => (
          <div className="form-grid" style={{ padding: 0 }} key={r.id}>
            <TextField label={`${r.label} · response (min)`} inputMode="numeric" value={r.response} onChange={(e) => setRow(i, "response", e.target.value)} error={fieldErrors[`response_${i}`]} />
            <TextField label={`${r.label} · resolution (min)`} inputMode="numeric" value={r.resolution} onChange={(e) => setRow(i, "resolution", e.target.value)} error={fieldErrors[`resolution_${i}`]} />
          </div>
        ))}
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save policy"}</Button>
      </div>
    </Modal>
  );
}
