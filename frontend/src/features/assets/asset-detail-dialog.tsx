"use client";

import { useState } from "react";
import { AssetStatusBadge, ConditionBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { ErrorState, TableSkeleton } from "@/components/ui/feedback";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { useAuth } from "@/features/auth/auth-context";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { formatDate, formatDateTime } from "@/lib/format";
import { CONDITION_LABEL } from "@/lib/mappers";
import { assignAsset, createMaintenance, getAsset, listAssignments, listMaintenance, returnAsset, setAssetStatus } from "@/services/assets.service";
import { listUsers } from "@/services/users.service";
import type { Asset, AssetCondition } from "@/types/domain";

const CONDITIONS = Object.keys(CONDITION_LABEL) as AssetCondition[];
type Tab = "overview" | "assignments" | "maintenance";

export function AssetDetailDialog({ assetId, onClose, onChanged, onEdit }: { assetId: number; onClose: () => void; onChanged: () => void; onEdit?: (asset: Asset) => void }) {
  const { can } = useAuth();
  const [tab, setTab] = useState<Tab>("overview");
  const [version, setVersion] = useState(0);
  const asset = useApiQuery(`asset:${assetId}:${version}`, (s) => getAsset(assetId, s));
  const assignments = useApiQuery(`asset-assign:${assetId}:${version}`, (s) => listAssignments(assetId, s), { enabled: tab === "assignments" && can("assets.view") });
  const maintenance = useApiQuery(`asset-maint:${assetId}:${version}`, (s) => listMaintenance(assetId, s), { enabled: tab === "maintenance" && can("assets.view") });
  const users = useApiQuery("asset-assign-users", (s) => listUsers({ per_page: 100, is_active: true }, s), { enabled: can("assets.assign") && can("users.view") });

  const [userId, setUserId] = useState<number | "">("");
  const [returnCondition, setReturnCondition] = useState<AssetCondition>("good");
  const [maintType, setMaintType] = useState("repair");
  const [maintDesc, setMaintDesc] = useState("");
  const [maintCost, setMaintCost] = useState("");

  const changed = () => { setVersion((v) => v + 1); onChanged(); };
  const assign = useMutation((id: number) => assignAsset(assetId, { user_id: id }), { successMessage: "Asset assigned", onSuccess: changed });
  const giveBack = useMutation(() => returnAsset(assetId, { condition: returnCondition }), { successMessage: "Asset returned", onSuccess: changed });
  const status = useMutation((s: "available" | "maintenance" | "damaged" | "retired") => setAssetStatus(assetId, { status: s }), { successMessage: "Status updated", onSuccess: changed });
  const addMaint = useMutation(() => createMaintenance(assetId, { maintenance_type: maintType.trim(), description: maintDesc.trim(), cost: maintCost.trim() || undefined }), {
    successMessage: "Maintenance record added",
    onSuccess: () => { setMaintDesc(""); setMaintCost(""); changed(); },
  });
  const a = asset.data;
  const busy = assign.pending || giveBack.pending || status.pending;

  return (
    <Modal open title={a ? `${a.asset_code} · ${[a.brand, a.model].filter(Boolean).join(" ") || a.category.name}` : "Asset"} onClose={onClose} wide>
      <div className="modal-body">
        <div className="tabs-row" role="tablist">
          {(["overview", "assignments", "maintenance"] as Tab[]).map((t) => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
        {asset.error ? <ErrorState error={asset.error} onRetry={asset.reload} /> : !a ? <TableSkeleton rows={4} /> : tab === "overview" ? (
          <>
            <div className="detail-fields" style={{ padding: 0, gridTemplateColumns: "repeat(3, 1fr)" }}>
              <div><span>Status</span><AssetStatusBadge status={a.status} /></div>
              <div><span>Condition</span><ConditionBadge condition={a.condition} /></div>
              <div><span>Category</span><strong>{a.category.name}</strong></div>
              <div><span>Serial</span><strong>{a.serial_number ?? "—"}</strong></div>
              <div><span>Location</span><strong>{a.location ?? "—"}</strong></div>
              <div><span>Assigned to</span><strong>{a.assigned_to?.name ?? "—"}</strong></div>
              <div><span>Purchased</span><strong>{formatDate(a.purchase_date)}</strong></div>
              <div><span>Warranty until</span><strong>{formatDate(a.warranty_expiration)}</strong></div>
            </div>
            {can("assets.update") && onEdit && <div><Button variant="secondary" className="button-sm" onClick={() => onEdit(a)}>Edit details</Button></div>}
            {a.description && <p className="pre-wrap text-muted" style={{ fontSize: 11, margin: 0 }}>{a.description}</p>}
            {can("assets.assign") && a.status === "available" && (
              <div className="form-grid" style={{ padding: 0, alignItems: "end" }}>
                <SelectField label="Assign to" value={userId} onChange={(e) => setUserId(e.target.value ? Number(e.target.value) : "")} hint={can("users.view") ? undefined : "You need permission to list users."}>
                  <option value="">Select user</option>
                  {(users.data?.rows ?? []).map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email}</option>)}
                </SelectField>
                <div><Button disabled={userId === "" || busy} onClick={() => userId !== "" && void assign.run(userId)}>Assign asset</Button></div>
              </div>
            )}
            {can("assets.assign") && a.status === "assigned" && (
              <div className="form-grid" style={{ padding: 0, alignItems: "end" }}>
                <SelectField label="Condition on return" value={returnCondition} onChange={(e) => setReturnCondition(e.target.value as AssetCondition)}>
                  {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
                </SelectField>
                <div><Button variant="secondary" disabled={busy} onClick={() => void giveBack.run()}>Return asset</Button></div>
              </div>
            )}
            {can("assets.update") && a.status !== "assigned" && (
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {(["available", "maintenance", "damaged", "retired"] as const).filter((s) => s !== a.status).map((s) => (
                  <Button key={s} variant={s === "retired" ? "danger" : "secondary"} className="button-sm" disabled={busy} onClick={() => void status.run(s)}>Mark {s}</Button>
                ))}
              </div>
            )}
          </>
        ) : tab === "assignments" ? (
          assignments.error ? <ErrorState error={assignments.error} onRetry={assignments.reload} /> : !assignments.data ? <TableSkeleton rows={3} /> : assignments.data.length === 0 ? <p className="text-muted" style={{ fontSize: 11 }}>This asset has never been assigned.</p> : (
            <div className="table-wrap" style={{ padding: 0 }}><table><thead><tr><th>User</th><th>Assigned</th><th>Returned</th><th>By</th></tr></thead><tbody>
              {assignments.data.map((r) => <tr key={r.id}><td><strong>{r.user.name}</strong></td><td>{formatDateTime(r.assigned_at)}</td><td>{r.returned_at ? formatDateTime(r.returned_at) : "In use"}</td><td>{r.assigned_by?.name ?? "—"}</td></tr>)}
            </tbody></table></div>
          )
        ) : (
          <>
            {maintenance.error ? <ErrorState error={maintenance.error} onRetry={maintenance.reload} /> : !maintenance.data ? <TableSkeleton rows={3} /> : maintenance.data.length === 0 ? <p className="text-muted" style={{ fontSize: 11 }}>No maintenance records.</p> : (
              <div className="table-wrap" style={{ padding: 0 }}><table><thead><tr><th>Type</th><th>Description</th><th>Started</th><th>Cost</th></tr></thead><tbody>
                {maintenance.data.map((r) => <tr key={r.id}><td><strong>{r.maintenance_type}</strong></td><td style={{ whiteSpace: "normal" }}>{r.description}</td><td>{formatDate(r.started_at)}</td><td>{r.cost ?? "—"}</td></tr>)}
              </tbody></table></div>
            )}
            {can("assets.maintenance") && (
              <div className="form-grid" style={{ padding: 0 }}>
                <TextField label="Type" value={maintType} onChange={(e) => setMaintType(e.target.value)} />
                <TextField label="Cost" inputMode="decimal" value={maintCost} onChange={(e) => setMaintCost(e.target.value)} />
                <TextAreaField label="Description" full rows={2} value={maintDesc} onChange={(e) => setMaintDesc(e.target.value)} />
                <div><Button disabled={!maintType.trim() || !maintDesc.trim() || addMaint.pending} onClick={() => void addMaint.run()}>Add record</Button></div>
              </div>
            )}
            <FormBanner message={null} />
          </>
        )}
      </div>
    </Modal>
  );
}
