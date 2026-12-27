"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormBanner } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { SelectField, TextAreaField, TextField } from "@/components/forms/fields";
import { useAssetCategories } from "@/features/lookups/use-lookups";
import { useSubmit } from "@/hooks/use-submit";
import { CONDITION_LABEL } from "@/lib/mappers";
import { createAsset, updateAsset } from "@/services/assets.service";
import type { Asset, AssetCondition, AssetInput } from "@/types/domain";

const CONDITIONS = Object.keys(CONDITION_LABEL) as AssetCondition[];

export function AssetFormDialog({ asset, open, onClose, onSaved }: { asset: Asset | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const categories = useAssetCategories();
  const { pending, fieldErrors, message, submit, setFieldErrors } = useSubmit();
  const [v, setV] = useState({
    asset_code: asset?.asset_code ?? "",
    category_id: asset?.category.id ?? 0,
    brand: asset?.brand ?? "",
    model: asset?.model ?? "",
    serial_number: asset?.serial_number ?? "",
    purchase_date: asset?.purchase_date?.slice(0, 10) ?? "",
    warranty_expiration: asset?.warranty_expiration?.slice(0, 10) ?? "",
    condition: (asset?.condition ?? "good") as AssetCondition,
    location: asset?.location ?? "",
    description: asset?.description ?? "",
  });
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => setV((c) => ({ ...c, [key]: value }));

  const save = async () => {
    const local: Record<string, string> = {};
    if (!v.asset_code.trim()) local.asset_code = "Enter an asset code";
    if (!v.category_id) local.category_id = "Choose a category";
    setFieldErrors(local);
    if (Object.keys(local).length) return;
    const input: AssetInput = { asset_code: v.asset_code.trim(), category_id: v.category_id, condition: v.condition };
    (["brand", "model", "serial_number", "purchase_date", "warranty_expiration", "location", "description"] as const).forEach((k) => { if (v[k].trim()) input[k] = v[k].trim(); });
    const ok = await submit(() => (asset ? updateAsset(asset.id, input) : createAsset(input)));
    if (ok) { toast.success(asset ? "Asset updated" : "Asset created"); onSaved(); onClose(); }
  };

  return (
    <Modal open={open} title={asset ? `Edit ${asset.asset_code}` : "Add asset"} onClose={onClose} wide>
      <div className="modal-body">
        <FormBanner message={message} />
        <div className="form-grid" style={{ padding: 0 }}>
          <TextField label="Asset code" required value={v.asset_code} onChange={(e) => set("asset_code", e.target.value)} error={fieldErrors.asset_code} placeholder="AST-001" />
          <SelectField label="Category" required value={v.category_id} onChange={(e) => set("category_id", Number(e.target.value))} error={fieldErrors.category_id}>
            <option value={0}>Select category</option>
            {(categories.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <TextField label="Brand" value={v.brand} onChange={(e) => set("brand", e.target.value)} error={fieldErrors.brand} />
          <TextField label="Model" value={v.model} onChange={(e) => set("model", e.target.value)} error={fieldErrors.model} />
          <TextField label="Serial number" value={v.serial_number} onChange={(e) => set("serial_number", e.target.value)} error={fieldErrors.serial_number} />
          <SelectField label="Condition" value={v.condition} onChange={(e) => set("condition", e.target.value as AssetCondition)} error={fieldErrors.condition}>
            {CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABEL[c]}</option>)}
          </SelectField>
          <TextField label="Purchase date" type="date" value={v.purchase_date} onChange={(e) => set("purchase_date", e.target.value)} error={fieldErrors.purchase_date} />
          <TextField label="Warranty expires" type="date" value={v.warranty_expiration} onChange={(e) => set("warranty_expiration", e.target.value)} error={fieldErrors.warranty_expiration} />
          <TextField label="Location" full value={v.location} onChange={(e) => set("location", e.target.value)} error={fieldErrors.location} />
          <TextAreaField label="Description" full rows={3} value={v.description} onChange={(e) => set("description", e.target.value)} error={fieldErrors.description} />
        </div>
      </div>
      <div className="modal-footer">
        <Button variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        <Button onClick={() => void save()} disabled={pending}>{pending ? "Saving…" : "Save asset"}</Button>
      </div>
    </Modal>
  );
}
