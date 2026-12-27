"use client";

import { Archive, Filter, Laptop, LockKeyhole, Package, Plus, RefreshCw, UserCheck, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { AssetStatusBadge, ConditionBadge } from "@/components/ui/badges";
import { Button } from "@/components/ui/button";
import { KpiCard, PageHeader, PageMotion, SectionCard } from "@/components/ui/card";
import { EmptyState, ErrorState, FetchingBar, TableSkeleton } from "@/components/ui/feedback";
import { Pagination } from "@/components/ui/pagination";
import { SearchInput } from "@/components/ui/search-input";
import { useAuth } from "@/features/auth/auth-context";
import { useAssetCategories } from "@/features/lookups/use-lookups";
import { useApiQuery } from "@/hooks/use-api-query";
import { ASSET_STATUS_LABEL } from "@/lib/mappers";
import { getDashboardOverview } from "@/services/reports.service";
import { listAssets, type AssetListQuery } from "@/services/assets.service";
import type { Asset, AssetStatusCode } from "@/types/domain";
import { AssetDetailDialog } from "./asset-detail-dialog";
import { AssetFormDialog } from "./asset-form-dialog";

const STATUSES = Object.keys(ASSET_STATUS_LABEL) as AssetStatusCode[];

export function AssetsView() {
  const { can } = useAuth();
  const params = useSearchParams();
  const [search, setSearch] = useState(params.get("search") ?? "");
  const [status, setStatus] = useState<AssetStatusCode | "">("");
  const [categoryId, setCategoryId] = useState<number | "">("");
  const [page, setPage] = useState(1);
  const [formFor, setFormFor] = useState<Asset | "new" | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const categories = useAssetCategories();

  const query: AssetListQuery = { page, per_page: 10, search: search || undefined, status: status || undefined, category_id: categoryId || undefined };
  const list = useApiQuery(`assets:${JSON.stringify(query)}`, (s) => listAssets(query, s));
  const overview = useApiQuery("assets-overview", (s) => getDashboardOverview(s));
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const refresh = () => { list.reload(); overview.reload(); };

  const counts = overview.data?.assets ?? {};
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const manage = can("assets.create");

  return (
    <PageMotion>
      <PageHeader
        eyebrow="IT OPERATIONS"
        title="Asset Inventory"
        description="Track every device, location, and assignment across your organization."
        action={manage ? <Button icon={<Plus size={17} />} onClick={() => setFormFor("new")}>Add asset</Button> : <span className="read-only-note save-note"><LockKeyhole size={14} /> {can("assets.view") ? "View only" : "Your assigned assets"}</span>}
      />
      {overview.data && (
        <div className="kpi-grid compact">
          <KpiCard label="Total assets" value={String(total)} change="In your view" icon={Package} tone="green" />
          <KpiCard label="Assigned" value={String(counts.assigned ?? 0)} change="In use" icon={UserCheck} tone="blue" />
          <KpiCard label="Available" value={String(counts.available ?? 0)} change="Ready to assign" icon={Archive} tone="amber" />
          <KpiCard label="In maintenance" value={String(counts.maintenance ?? 0)} change="Being serviced" icon={RefreshCw} tone="red" />
        </div>
      )}
      <SectionCard className="table-card">
        <div className="filter-bar">
          <SearchInput value={search} onChange={(v) => reset(() => setSearch(v))} placeholder="Search by code, brand, model, serial..." />
          <div className="filters">
            <label><Filter size={15} />
              <select aria-label="Status" value={status} onChange={(e) => reset(() => setStatus(e.target.value as AssetStatusCode | ""))}>
                <option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{ASSET_STATUS_LABEL[s]}</option>)}
              </select></label>
            <label><Laptop size={15} />
              <select aria-label="Category" value={categoryId} onChange={(e) => reset(() => setCategoryId(e.target.value ? Number(e.target.value) : ""))}>
                <option value="">All categories</option>{(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          </div>
        </div>
        <div className="active-filters">{search && <button onClick={() => reset(() => setSearch(""))}>Search: {search} <X size={13} /></button>}</div>
        <FetchingBar active={list.fetching && !!list.data} />
        {list.error ? <ErrorState error={list.error} onRetry={list.reload} /> : !list.data ? <TableSkeleton rows={8} /> : list.data.rows.length === 0 ? (
          <EmptyState icon={Laptop} title="No assets found" description="Try adjusting your search or filters." action={manage ? <Button icon={<Plus size={16} />} onClick={() => setFormFor("new")}>Add asset</Button> : undefined} />
        ) : (
          <>
            <div className="table-wrap"><table className="wide-table"><thead><tr><th>Code</th><th>Category</th><th>Brand / Model</th><th>Serial</th><th>Assigned user</th><th>Location</th><th>Condition</th><th>Status</th></tr></thead><tbody>
              {list.data.rows.map((a) => (
                <tr key={a.id} onClick={() => setOpenId(a.id)}>
                  <td><strong className="ticket-link">{a.asset_code}</strong></td>
                  <td>{a.category.name}</td>
                  <td>{[a.brand, a.model].filter(Boolean).join(" ") || "—"}</td>
                  <td className="muted-cell">{a.serial_number ?? "—"}</td>
                  <td>{a.assigned_to?.name ?? "—"}</td>
                  <td>{a.location ?? "—"}</td>
                  <td><ConditionBadge condition={a.condition} /></td>
                  <td><AssetStatusBadge status={a.status} /></td>
                </tr>
              ))}
            </tbody></table></div>
            <Pagination meta={list.data.meta} noun="assets" onPage={setPage} />
          </>
        )}
      </SectionCard>
      {formFor && <AssetFormDialog asset={formFor === "new" ? null : formFor} open onClose={() => setFormFor(null)} onSaved={refresh} />}
      {openId !== null && <AssetDetailDialog assetId={openId} onClose={() => setOpenId(null)} onChanged={refresh} onEdit={(a) => { setOpenId(null); setFormFor(a); }} />}
    </PageMotion>
  );
}
