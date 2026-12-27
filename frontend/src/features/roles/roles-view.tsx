"use client";

import { Lock, Pencil, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { CardSkeleton, ErrorState } from "@/components/ui/feedback";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useSubmit } from "@/hooks/use-submit";
import { cx } from "@/lib/format";
import { listPermissions, listRoles, setRolePermissions } from "@/services/users.service";
import type { Permission, Role } from "@/types/domain";

const TONES = ["bg-red-50 text-red-700", "bg-blue-50 text-blue-700", "bg-emerald-50 text-emerald-700", "bg-slate-100 text-slate-700"];

function PermissionDialog({ role, permissions, onClose, onSaved }: { role: Role; permissions: Permission[]; onClose: () => void; onSaved: () => void }) {
  const { pending, message, submit } = useSubmit();
  const [selected, setSelected] = useState<string[]>(role.permissions);
  const groups = permissions.reduce<Record<string, Permission[]>>((acc, p) => { (acc[p.module] ??= []).push(p); return acc; }, {});
  const toggle = (name: string, on: boolean) => setSelected((s) => (on ? [...s, name] : s.filter((n) => n !== name)));

  const save = async () => {
    const ok = await submit(() => setRolePermissions(role.id, selected));
    if (ok) { toast.success(`${role.display_name} permissions updated`); onSaved(); onClose(); }
  };

  return (
    <Modal open title={`${role.display_name} permissions`} onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <p className="form-hint" style={{ margin: 0 }}>Changes apply to everyone with this role the next time their permissions load.</p>
        <div style={{ maxHeight: 420, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
          {Object.entries(groups).map(([module, items]) => (
            <div key={module}>
              <strong style={{ fontSize: 11, textTransform: "capitalize" }}>{module.replace(/_/g, " ")}</strong>
              <div className="checkbox-grid">
                {items.map((p) => (
                  <label key={p.id}><input type="checkbox" checked={selected.includes(p.name)} onChange={(e) => toggle(p.name, e.target.checked)} /><span>{p.name}<small>{p.description}</small></span></label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="modal-footer"><Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save permissions"}</Button></div>
    </Modal>
  );
}

export function RolesView() {
  const { can } = useAuth();
  const roles = useApiQuery("roles", (s) => listRoles(s));
  const permissions = useApiQuery("permissions", (s) => listPermissions(s));
  const [editing, setEditing] = useState<Role | null>(null);

  return (
    <PageMotion>
      <PageHeader eyebrow="ORGANIZATION" title="Roles & Permissions" description="Set clear boundaries for what each role can see and manage." />
      <SectionCard className="simple-list-card">
        {roles.error ? <ErrorState error={roles.error} onRetry={roles.reload} /> : !roles.data ? <CardSkeleton height={200} /> : (
          <div className="simple-list">
            {roles.data.map((r, i) => (
              <div key={r.id}>
                <span className={cx("simple-list-icon", TONES[i % TONES.length])}><ShieldCheck size={18} /></span>
                <div><strong>{r.display_name}</strong><span>{r.description ?? r.name} · {r.permissions.length} permissions</span></div>
                <div className="simple-list-actions">
                  {r.name === "super_admin" ? <span className="save-note"><Lock size={13} /> Fixed</span> : can("roles.manage") && permissions.data ? <button aria-label={`Edit ${r.display_name} permissions`} onClick={() => setEditing(r)}><Pencil size={15} /></button> : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>
      {editing && permissions.data && <PermissionDialog role={editing} permissions={permissions.data} onClose={() => setEditing(null)} onSaved={roles.reload} />}
    </PageMotion>
  );
}
