"use client";

import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ActiveBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { FormBanner } from "@/components/ui/form";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { useSubmit } from "@/hooks/use-submit";
import { createDepartment, deleteDepartment, listDepartments, listUsers, updateDepartment } from "@/services/users.service";
import type { Department } from "@/types/domain";

function DepartmentDialog({ department, onClose, onSaved }: { department: Department | null; onClose: () => void; onSaved: () => void }) {
  const { can } = useAuth();
  const users = useApiQuery("dept-managers", (s) => listUsers({ per_page: 100, is_active: true }, s), { enabled: can("users.view") });
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [name, setName] = useState(department?.name ?? "");
  const [code, setCode] = useState(department?.code ?? "");
  const [description, setDescription] = useState(department?.description ?? "");
  const [managerId, setManagerId] = useState(department?.manager?.id ?? 0);
  const [isActive, setIsActive] = useState(department?.is_active ?? true);

  const save = async () => {
    const local: Record<string, string> = {};
    if (!name.trim()) local.name = "Enter a name";
    if (!/^[A-Za-z0-9_-]{1,30}$/.test(code)) local.code = "Letters, numbers, - and _ only (max 30)";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const input = { name: name.trim(), code: code.trim(), description: description.trim() || undefined, manager_id: managerId || undefined, is_active: isActive };
    const ok = await submit(() => (department ? updateDepartment(department.id, input) : createDepartment(input)));
    if (ok) { toast.success(department ? "Department updated" : "Department created"); onSaved(); onClose(); }
  };

  return (
    <Modal open title={department ? "Edit department" : "Add department"} onClose={onClose}>
      <div className="modal-body">
        <FormBanner message={message} />
        <TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} />
        <TextField label="Code" required value={code} onChange={(e) => setCode(e.target.value)} error={fieldErrors.code} hint="Short unique code, for example FIN." />
        {can("users.view") && <SelectField label="Manager" value={managerId} onChange={(e) => setManagerId(Number(e.target.value))} error={fieldErrors.manager_id}><option value={0}>No manager</option>{(users.data?.rows ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectField>}
        <TextAreaField label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
        <label style={{ display: "flex", gap: 8, fontSize: 11 }}><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active</label>
      </div>
      <div className="modal-footer"><Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button><Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save"}</Button></div>
    </Modal>
  );
}

export function DepartmentsView() {
  const { can } = useAuth();
  const manage = can("departments.manage");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Department | "new" | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);
  const list = useApiQuery(`departments:${search}:${page}`, (s) => listDepartments({ page, per_page: 10, search: search || undefined }, s));
  const remove = useMutation((id: number) => deleteDepartment(id), { successMessage: "Department deleted", onSuccess: () => { setDeleting(null); list.reload(); } });

  return (
    <PageMotion>
      <PageHeader eyebrow="ORGANIZATION" title="Departments" description="Keep team ownership and routing up to date." action={manage ? <Button icon={<Plus size={17} />} onClick={() => setEditing("new")}>Add department</Button> : undefined} />
      <SectionCard className="table-card">
        <div className="filter-bar"><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search departments..." /></div>
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <TableSkeleton rows={5} /> : list.data.rows.length === 0 ? <EmptyState icon={Building2} title="No departments" description="Create a department to organize your users." /> : (
          <>
            <div className="table-wrap"><table><thead><tr><th>Department</th><th>Code</th><th>Manager</th><th>Status</th>{manage && <th />}</tr></thead><tbody>
              {list.data.rows.map((d) => (
                <tr key={d.id} style={{ cursor: "default" }}>
                  <td><div className="person-cell"><span className="department-icon"><Building2 size={16} /></span><span><strong>{d.name}</strong>{d.description && <small style={{ display: "block", color: "#98a79f" }}>{d.description}</small>}</span></div></td>
                  <td>{d.code}</td><td>{d.manager?.name ?? "—"}</td><td><ActiveBadge active={d.is_active} /></td>
                  {manage && <td><button className="row-menu" aria-label={`Edit ${d.name}`} onClick={() => setEditing(d)}><Pencil size={15} /></button><button className="row-menu" aria-label={`Delete ${d.name}`} onClick={() => setDeleting(d)}><Trash2 size={15} /></button></td>}
                </tr>
              ))}
            </tbody></table></div>
            <Pagination meta={list.data.meta} noun="departments" onPage={setPage} />
          </>
        )}
      </SectionCard>
      {editing && <DepartmentDialog department={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={list.reload} />}
      <ConfirmDialog open={!!deleting} danger title="Delete department" description={`Delete ${deleting?.name ?? ""}? A department that still has users cannot be deleted.`} confirmLabel="Delete" pending={remove.pending} onClose={() => setDeleting(null)} onConfirm={() => deleting && void remove.run(deleting.id)} />
    </PageMotion>
  );
}
