"use client";

import { Filter, Plus, Users } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ActiveBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, FetchingBar, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { formatDateTime } from "@/lib/format";
import { ROLE_LABEL, roleLabel } from "@/lib/mappers";
import { listUsers } from "@/services/users.service";
import type { UserRecord } from "@/types/domain";
import { CreateUserDialog, EditUserDialog } from "./user-dialogs";

export function UsersView() {
  const { can } = useAuth();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState<"" | "true" | "false">("");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserRecord | null>(null);

  const query = { page, per_page: 10, search: search || undefined, role: role || undefined, is_active: active === "" ? undefined : active === "true" };
  const list = useApiQuery(`users:${JSON.stringify(query)}`, (s) => listUsers(query, s));
  const reset = (fn: () => void) => { fn(); setPage(1); };

  return (
    <PageMotion>
      <PageHeader eyebrow="ORGANIZATION" title="Users" description="Manage employee access and keep your directory up to date." action={can("users.create") ? <Button icon={<Plus size={17} />} onClick={() => setCreating(true)}>Add user</Button> : undefined} />
      <SectionCard className="table-card">
        <div className="filter-bar">
          <SearchInput value={search} onChange={(v) => reset(() => setSearch(v))} placeholder="Search by name or e-mail..." />
          <div className="filters">
            <label><Filter size={15} /><select aria-label="Role" value={role} onChange={(e) => reset(() => setRole(e.target.value))}><option value="">All roles</option>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label><Users size={15} /><select aria-label="Status" value={active} onChange={(e) => reset(() => setActive(e.target.value as "" | "true" | "false"))}><option value="">Any status</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
          </div>
        </div>
        <FetchingBar active={list.fetching && !!list.data} />
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <TableSkeleton rows={8} /> : list.data.rows.length === 0 ? <EmptyState icon={Users} title="No users found" description="Try adjusting your search or filters." /> : (
          <>
            <div className="table-wrap"><table><thead><tr><th>Employee</th><th>E-mail</th><th>Department</th><th>Role</th><th>Last sign-in</th><th>Status</th></tr></thead><tbody>
              {list.data.rows.map((u) => (
                <tr key={u.id} onClick={() => setEditing(u)}>
                  <td><div className="person-cell"><Avatar name={u.name} seed={u.id} /><strong>{u.name}</strong></div></td>
                  <td>{u.email}</td><td>{u.department?.name ?? "—"}</td><td>{u.roles.map(roleLabel).join(", ") || "—"}</td>
                  <td>{u.last_login_at ? formatDateTime(u.last_login_at) : "Never"}</td><td><ActiveBadge active={u.is_active} /></td>
                </tr>
              ))}
            </tbody></table></div>
            <Pagination meta={list.data.meta} noun="users" onPage={setPage} />
          </>
        )}
      </SectionCard>
      {creating && <CreateUserDialog onClose={() => setCreating(false)} onSaved={list.reload} />}
      {editing && <EditUserDialog user={editing} onClose={() => setEditing(null)} onSaved={list.reload} />}
    </PageMotion>
  );
}
