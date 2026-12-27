import {
  ASSET_STATUS_LABEL,
  ASSET_STATUS_STYLE,
  CONDITION_LABEL,
  CONDITION_STYLE,
  PRIORITY_LABEL,
  PRIORITY_STYLE,
  SLA_LABEL,
  SLA_STYLE,
  STATUS_LABEL,
  STATUS_STYLE,
} from "@/lib/mappers";
import { cx } from "@/lib/format";
import type {
  AssetCondition,
  AssetStatusCode,
  PriorityCode,
  SlaStatusCode,
  TicketStatusCode,
} from "@/types/domain";

export function StatusBadge({ status }: { status: TicketStatusCode }) {
  return (
    <span className={cx("badge", STATUS_STYLE[status])}>
      <span className="badge-dot" />
      {STATUS_LABEL[status]}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: PriorityCode }) {
  return (
    <span className={cx("badge", PRIORITY_STYLE[priority])}>
      <span className="badge-dot" />
      {PRIORITY_LABEL[priority]}
    </span>
  );
}

export function SlaBadge({ status }: { status: SlaStatusCode }) {
  return (
    <span className={cx("badge", SLA_STYLE[status])}>
      <span className={cx("badge-dot", status === "breached" && "pulse-dot")} />
      {SLA_LABEL[status]}
    </span>
  );
}

export function AssetStatusBadge({ status }: { status: AssetStatusCode }) {
  return (
    <span className={cx("badge", ASSET_STATUS_STYLE[status])}>
      <span className="badge-dot" />
      {ASSET_STATUS_LABEL[status]}
    </span>
  );
}

export function ConditionBadge({ condition }: { condition: AssetCondition }) {
  return (
    <span className={cx("badge", CONDITION_STYLE[condition])}>
      <span className="badge-dot" />
      {CONDITION_LABEL[condition]}
    </span>
  );
}

export function ActiveBadge({ active }: { active: boolean }) {
  return (
    <span className={cx("badge", active ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700")}>
      <span className="badge-dot" />
      {active ? "Active" : "Inactive"}
    </span>
  );
}
