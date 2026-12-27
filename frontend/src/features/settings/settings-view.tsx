"use client";

import { AlertCircle, Bell, Gauge, Pencil, Plus, Settings as SettingsIcon, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { CardSkeleton, ErrorState } from "@/components/ui/feedback";
import { ConfirmDialog, Modal } from "@/components/ui/modal";
import { TextAreaField, TextField } from "@/components/forms/fields";
import { useAuth } from "@/features/auth/auth-context";
import { useAssetCategories, useTicketCategories, useTicketPriorities } from "@/features/lookups/use-lookups";
import { useApiQuery } from "@/hooks/use-api-query";
import { useMutation } from "@/hooks/use-mutation";
import { useSubmit } from "@/hooks/use-submit";
import { cx } from "@/lib/format";
import { PRIORITY_STYLE } from "@/lib/mappers";
import { createAssetCategory, createTicketCategory, deleteAssetCategory, deleteTicketCategory, updateAssetCategory, updateTicketCategory } from "@/services/lookups.service";
import { listSettings, updateSetting } from "@/services/settings.service";
import type { SettingItem } from "@/types/domain";

type Section = "general" | "categories" | "priority";

function SettingRow({ item, canManage, onSaved }: { item: SettingItem; canManage: boolean; onSaved: () => void }) {
  const [value, setValue] = useState(String(item.value));
  const [error, setError] = useState<string | undefined>();
  const save = useMutation(() => updateSetting(item.key, Number(value)), { successMessage: "Setting saved", onSuccess: onSaved, toastError: false });
  const dirty = Number(value) !== item.value;
  const submit = async () => {
    const n = Number(value);
    if (!Number.isInteger(n) || n < item.min || n > item.max) { setError(`Enter a whole number from ${item.min} to ${item.max}`); return; }
    setError(undefined);
    const r = await save.run();
    if (!r.ok) setError(r.error.errors ? Object.values(r.error.errors)[0]?.[0] : r.error.message);
  };
  return (
    <div className="toggle-row" style={{ alignItems: "flex-start" }}>
      <div><strong>{item.key}</strong><p>{item.description}</p>{error && <span className="field-error">{error}</span>}</div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input aria-label={item.key} inputMode="numeric" value={value} disabled={!canManage} onChange={(e) => setValue(e.target.value)} style={{ width: 70, height: 32, border: "1px solid #dfeae3", borderRadius: 8, padding: "0 8px", fontSize: 11 }} />
        {canManage && <Button className="button-sm" disabled={!dirty || save.pending} onClick={() => void submit()}>{save.pending ? "…" : "Save"}</Button>}
      </div>
    </div>
  );
}

type Category = { id: number; name: string; description: string | null; is_active?: boolean };

function CategoryList({ title, items, onReload, create, update, remove }: { title: string; items: Category[]; onReload: () => void; create: (i: { name: string; description?: string }) => Promise<unknown>; update: (id: number, i: { name: string; description?: string }) => Promise<unknown>; remove: (id: number) => Promise<void> }) {
  const [editing, setEditing] = useState<Category | "new" | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const { pending, fieldErrors, submit, setFieldErrors } = useSubmit();
  const del = useMutation((id: number) => remove(id), { successMessage: "Category deleted", onSuccess: () => { setDeleting(null); onReload(); } });

  const open = (c: Category | "new") => { setEditing(c); setName(c === "new" ? "" : c.name); setDescription(c === "new" ? "" : (c.description ?? "")); setFieldErrors({}); };
  const save = async () => {
    if (!name.trim()) { setFieldErrors({ name: "Enter a name" }); return; }
    const input = { name: name.trim(), description: description.trim() || undefined };
    const ok = await submit(() => (editing === "new" ? create(input) : update((editing as Category).id, input)));
    if (ok) { toast.success("Category saved"); setEditing(null); onReload(); }
  };

  return (
    <SectionCard title={title} action={<Button variant="secondary" className="button-sm" icon={<Plus size={14} />} onClick={() => open("new")}>Add</Button>}>
      <div className="simple-list">
        {items.map((c) => (
          <div key={c.id}>
            <span className={cx("simple-list-icon", "bg-blue-50 text-blue-700")}><Tag size={18} /></span>
            <div><strong>{c.name}</strong><span>{c.description ?? "No description"}{c.is_active === false && " · inactive"}</span></div>
            <div className="simple-list-actions"><button aria-label={`Edit ${c.name}`} onClick={() => open(c)}><Pencil size={15} /></button><button aria-label={`Delete ${c.name}`} onClick={() => setDeleting(c)}><Trash2 size={15} /></button></div>
          </div>
        ))}
      </div>
      <Modal open={!!editing} title={editing === "new" ? `Add to ${title.toLowerCase()}` : "Edit category"} onClose={() => setEditing(null)}>
        <div className="modal-body"><TextField label="Name" required value={name} onChange={(e) => setName(e.target.value)} error={fieldErrors.name} /><TextAreaField label="Description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} error={fieldErrors.description} /></div>
        <div className="modal-footer"><Button variant="secondary" onClick={() => setEditing(null)} disabled={pending}>Cancel</Button><Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save"}</Button></div>
      </Modal>
      <ConfirmDialog open={!!deleting} danger title="Delete category" description={`Delete ${deleting?.name ?? ""}? Categories already in use cannot be deleted.`} confirmLabel="Delete" pending={del.pending} onClose={() => setDeleting(null)} onConfirm={() => deleting && void del.run(deleting.id)} />
    </SectionCard>
  );
}

export function SettingsView() {
  const { can } = useAuth();
  const router = useRouter();
  const raw = useSearchParams().get("section");
  const section: Section = raw === "categories" || raw === "priority" ? raw : "general";
  const settings = useApiQuery("settings", (s) => listSettings(s));
  const ticketCats = useTicketCategories();
  const assetCats = useAssetCategories();
  const priorities = useTicketPriorities();
  const canCategories = can("categories.manage");

  const nav: Array<[Section | "sla", string, typeof SettingsIcon]> = [["general", "General", SettingsIcon], ...(canCategories ? [["categories", "Categories", Tag] as [Section, string, typeof SettingsIcon]] : []), ["priority", "Priorities", AlertCircle], ["sla", "SLA configuration", Gauge]];

  return (
    <PageMotion>
      <PageHeader eyebrow="SYSTEM" title="Settings" description="Tune CloudDesk to match the way your service desk operates." />
      <div className="settings-layout">
        <div className="settings-nav">
          {nav.map(([key, label, Icon]) => key === "sla" ? (
            can("sla.view") ? <Link key={key} href="/sla" className="button" style={{ justifyContent: "flex-start", background: "transparent", color: "#7a8d82", fontSize: 10, height: 37 }}><Icon size={16} /> {label}</Link> : null
          ) : (
            <button key={key} className={section === key ? "active" : ""} onClick={() => router.push(key === "general" ? "/settings" : `/settings?section=${key}`)}><Icon size={16} /> {label}</button>
          ))}
          <span className="form-hint" style={{ padding: "8px 11px", display: "flex", alignItems: "center", gap: 6 }}><Bell size={12} /> Notification preferences are not configurable yet.</span>
        </div>
        <div className="settings-content">
          {section === "general" && (
            <SectionCard title="Service desk rules">
              {settings.error ? <ErrorState error={settings.error} onRetry={settings.reload} /> : !settings.data ? <CardSkeleton height={120} /> : (
                <div className="toggle-list">{settings.data.map((item) => <SettingRow key={`${item.key}:${item.updated_at}`} item={item} canManage={can("settings.manage")} onSaved={settings.reload} />)}</div>
              )}
            </SectionCard>
          )}
          {section === "categories" && canCategories && (
            <>
              {ticketCats.error ? <ErrorState error={ticketCats.error} onRetry={ticketCats.reload} /> : !ticketCats.data ? <CardSkeleton height={160} /> : <CategoryList title="Ticket categories" items={ticketCats.data} onReload={ticketCats.reload} create={createTicketCategory} update={updateTicketCategory} remove={deleteTicketCategory} />}
              {assetCats.error ? <ErrorState error={assetCats.error} onRetry={assetCats.reload} /> : !assetCats.data ? <CardSkeleton height={160} /> : <CategoryList title="Asset categories" items={assetCats.data} onReload={assetCats.reload} create={createAssetCategory} update={updateAssetCategory} remove={deleteAssetCategory} />}
            </>
          )}
          {section === "priority" && (
            <SectionCard title="Ticket priorities">
              {priorities.error ? <ErrorState error={priorities.error} onRetry={priorities.reload} /> : !priorities.data ? <CardSkeleton height={120} /> : (
                <div className="simple-list">{priorities.data.map((p) => <div key={p.id}><span className={cx("simple-list-icon", PRIORITY_STYLE[p.code])}><AlertCircle size={18} /></span><div><strong>{p.name}</strong><span>Level {p.level}{p.is_active ? "" : " · inactive"}</span></div></div>)}</div>
              )}
              <p className="form-hint" style={{ padding: "0 20px 16px", margin: 0 }}>Priorities are fixed reference data. Response and resolution targets are managed under SLA.</p>
            </SectionCard>
          )}
        </div>
      </div>
    </PageMotion>
  );
}
