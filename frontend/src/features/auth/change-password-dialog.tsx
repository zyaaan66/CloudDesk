"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { TextField } from "@/components/forms/fields";
import { useSubmit } from "@/hooks/use-submit";
import { changePassword } from "@/services/auth.service";

export function ChangePasswordDialog({ onClose }: { onClose: () => void }) {
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");

  const save = async () => {
    const local: Record<string, string> = {};
    if (!current) local.current_password = "Enter your current password";
    if (next.length < 10 || !/[A-Za-z]/.test(next) || !/\d/.test(next)) local.password = "Use 10+ characters with letters and numbers";
    if (confirm !== next) local.confirm = "Passwords do not match";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const ok = await submit(() => changePassword({ current_password: current, password: next }));
    if (ok) { toast.success("Password changed. Other sessions were signed out."); onClose(); }
  };

  return (
    <Modal open title="Change password" onClose={onClose}>
      <div className="modal-body">
        <FormBanner message={message} />
        <TextField label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={fieldErrors.current_password} required />
        <TextField label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} error={fieldErrors.password} required hint="At least 10 characters, with letters and numbers." />
        <TextField label="Confirm new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={fieldErrors.confirm} required />
      </div>
      <div className="modal-footer"><Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Change password"}</Button></div>
    </Modal>
  );
}
