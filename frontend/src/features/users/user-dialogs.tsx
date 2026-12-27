"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { SelectField, TextField } from "@/components/forms/fields";
import { useAuth } from "@/features/auth/auth-context";
import { toApiError, useApiQuery } from "@/hooks/use-api-query";
import { useSubmit } from "@/hooks/use-submit";
import { roleLabel } from "@/lib/mappers";
import { createUser, deleteUser, listDepartments, listRoles, setUserActive, setUserDepartment, setUserRoles, updateUser } from "@/services/users.service";
import type { Role, UserRecord } from "@/types/domain";

function RoleChecks({ roles, selected, onChange }: { roles: Role[]; selected: number[]; onChange: (ids: number[]) => void }) {
  return (
    <div className="checkbox-grid">
      {roles.map((r) => (
        <label key={r.id}>
          <input type="checkbox" checked={selected.includes(r.id)} onChange={(e) => onChange(e.target.checked ? [...selected, r.id] : selected.filter((id) => id !== r.id))} />
          <span>{r.display_name}<small>{r.description}</small></span>
        </label>
      ))}
    </div>
  );
}

export function CreateUserDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { can } = useAuth();
  const departments = useApiQuery("user-form-departments", (s) => listDepartments({ per_page: 100, is_active: true }, s), { enabled: can("departments.view") });
  const roles = useApiQuery("user-form-roles", (s) => listRoles(s), { enabled: can("roles.view") });
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [v, setV] = useState({ name: "", email: "", password: "", department_id: 0 });
  const [roleIds, setRoleIds] = useState<number[]>([]);

  const save = async () => {
    const local: Record<string, string> = {};
    if (!v.name.trim()) local.name = "Enter a name";
    if (!/^\S+@\S+\.\S+$/.test(v.email)) local.email = "Enter a valid e-mail address";
    if (v.password.length < 10 || !/[A-Za-z]/.test(v.password) || !/\d/.test(v.password)) local.password = "Use 10+ characters with letters and numbers";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const ok = await submit(() => createUser({ name: v.name.trim(), email: v.email.trim(), password: v.password, department_id: v.department_id || undefined, role_ids: roleIds.length ? roleIds : undefined }));
    if (ok) { toast.success("User created"); onSaved(); onClose(); }
  };

  return (
    <Modal open title="Add user" onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <div className="form-grid" style={{ padding: 0 }}>
          <TextField label="Full name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} error={fieldErrors.name} />
          <TextField label="E-mail" required type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} error={fieldErrors.email} />
          <TextField label="Initial password" required type="password" autoComplete="new-password" value={v.password} onChange={(e) => setV({ ...v, password: e.target.value })} error={fieldErrors.password} hint="At least 10 characters, with letters and numbers." />
          {can("departments.view") && (
            <SelectField label="Department" value={v.department_id} onChange={(e) => setV({ ...v, department_id: Number(e.target.value) })} error={fieldErrors.department_id}>
              <option value={0}>No department</option>{(departments.data?.rows ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </SelectField>
          )}
        </div>
        {can("users.assign_roles") && roles.data && <><strong style={{ fontSize: 11 }}>Roles</strong><RoleChecks roles={roles.data} selected={roleIds} onChange={setRoleIds} />{fieldErrors.role_ids && <span className="field-error">{fieldErrors.role_ids}</span>}</>}
      </div>
      <div className="modal-footer"><Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button onClick={() => void save()} disabled={pending}>{pending ? "Creating…" : "Create user"}</Button></div>
    </Modal>
  );
}

export function EditUserDialog({ user, onClose, onSaved }: { user: UserRecord; onClose: () => void; onSaved: () => void }) {
  const { can, user: me } = useAuth();
  const departments = useApiQuery("user-edit-departments", (s) => listDepartments({ per_page: 100 }, s), { enabled: can("departments.view") && can("users.update") });
  const roles = useApiQuery("user-edit-roles", (s) => listRoles(s), { enabled: can("roles.view") && can("users.assign_roles") });
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [departmentId, setDepartmentId] = useState(user.department?.id ?? 0);
  const [roleIds, setRoleIds] = useState<number[] | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const effectiveRoleIds = roleIds ?? (roles.data ?? []).filter((r) => user.roles.includes(r.name)).map((r) => r.id);
  const self = me?.id === user.id;

  const save = async () => {
    const local: Record<string, string> = {};
    if (!name.trim()) local.name = "Enter a name";
    if (!/^\S+@\S+\.\S+$/.test(email)) local.email = "Enter a valid e-mail address";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const ok = await submit(async () => {
      if (can("users.update")) {
        if (name.trim() !== user.name || email.trim() !== user.email) await updateUser(user.id, { name: name.trim(), email: email.trim() });
        if (can("departments.view") && departmentId !== (user.department?.id ?? 0)) await setUserDepartment(user.id, departmentId || null);
      }
      if (can("users.assign_roles") && roleIds) await setUserRoles(user.id, roleIds);
    });
    if (ok) { toast.success("User updated"); onSaved(); onClose(); }
  };

  const act = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try { await fn(); toast.success(done); onSaved(); onClose(); } catch (caught) { toast.error(toApiError(caught).message); } finally { setBusy(false); setConfirmDelete(false); }
  };

  return (
    <Modal open title={user.name} onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <div className="form-grid" style={{ padding: 0 }}>
          <TextField label="Full name" value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} disabled={!can("users.update")} />
          <TextField label="E-mail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={fieldErrors.email} disabled={!can("users.update")} />
          {can("departments.view") && (
            <SelectField label="Department" value={departmentId} onChange={(e) => setDepartmentId(Number(e.target.value))} disabled={!can("users.update")}>
              <option value={0}>No department</option>{(departments.data?.rows ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </SelectField>
          )}
        </div>
        {can("users.assign_roles") && roles.data && <><strong style={{ fontSize: 11 }}>Roles</strong><RoleChecks roles={roles.data} selected={effectiveRoleIds} onChange={setRoleIds} />{fieldErrors.role_ids && <span className="field-error">{fieldErrors.role_ids}</span>}</>}
        {!can("users.assign_roles") && <p className="text-muted" style={{ fontSize: 11, margin: 0 }}>Roles: {user.roles.map(roleLabel).join(", ") || "none"}</p>}
        {can("users.update") && !self && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <Button variant="secondary" className="button-sm" disabled={busy} onClick={() => void act(() => setUserActive(user.id, !user.is_active), user.is_active ? "User deactivated" : "User activated")}>{user.is_active ? "Deactivate account" : "Activate account"}</Button>
            {can("users.delete") && <Button variant="danger" className="button-sm" disabled={busy} onClick={() => setConfirmDelete(true)}>Delete user</Button>}
          </div>
        )}
      </div>
      <div className="modal-footer"><Button variant="secondary" onClick={onClose} disabled={pending}>Close</Button>{(can("users.update") || can("users.assign_roles")) && <Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button>}</div>
      <ConfirmDialog open={confirmDelete} danger title="Delete user" description={`${user.name} will no longer be able to sign in. Their tickets and history are kept.`} confirmLabel="Delete" pending={busy} onClose={() => setConfirmDelete(false)} onConfirm={() => void act(() => deleteUser(user.id), "User deleted")} />
    </Modal>
  );
}
