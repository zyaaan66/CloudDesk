import { AlertCircle, LockKeyhole, RefreshCw } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { ApiError } from "@/lib/api-client";
import { Button } from "./button";
import { cx } from "@/lib/format";

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">
        <Icon size={22} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
}: {
  error: ApiError;
  onRetry?: () => void;
}) {
  if (error.status === 403) return <ForbiddenState />;
  return (
    <div className="error-state" role="alert">
      <span className="empty-icon">
        <AlertCircle size={22} />
      </span>
      <h3>{error.status === 0 ? "Can't reach the server" : "Something went wrong"}</h3>
      <p>{error.message}</p>
      {onRetry && (
        <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function ForbiddenState() {
  return (
    <div className="error-state" role="alert">
      <span className="empty-icon">
        <LockKeyhole size={22} />
      </span>
      <h3>You don’t have access to this page</h3>
      <p>Your role does not include the permission needed here. Ask an administrator if you think this is a mistake.</p>
    </div>
  );
}

export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cx("skeleton", className)} style={style} aria-hidden="true" />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, index) => (
        <div className="skeleton-row" key={index}>
          <Skeleton style={{ width: 28, height: 28, borderRadius: 99 }} />
          <Skeleton style={{ flex: 1, height: 12 }} />
          <Skeleton style={{ width: 90, height: 12 }} />
          <Skeleton style={{ width: 70, height: 20, borderRadius: 99 }} />
        </div>
      ))}
    </div>
  );
}

export function KpiSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className={cx("kpi-grid", count === 4 && "compact")} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, index) => (
        <div className="kpi-card" key={index}>
          <Skeleton style={{ width: 32, height: 32, borderRadius: 10 }} />
          <div className="kpi-info" style={{ flex: 1 }}>
            <Skeleton style={{ width: "60%", height: 10 }} />
            <Skeleton style={{ width: "40%", height: 22 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CardSkeleton({ height = 220 }: { height?: number }) {
  return (
    <div className="card" aria-busy="true" aria-label="Loading" style={{ padding: 20 }}>
      <Skeleton style={{ width: 140, height: 14, marginBottom: 18 }} />
      <Skeleton style={{ width: "100%", height }} />
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="page-content" aria-busy="true" aria-label="Loading">
      <div className="page-header">
        <div>
          <Skeleton style={{ width: 70, height: 9 }} />
          <Skeleton style={{ width: 220, height: 24, marginTop: 10 }} />
        </div>
      </div>
      <div className="card">
        <TableSkeleton />
      </div>
    </div>
  );
}

export function FetchingBar({ active }: { active: boolean }) {
  return active ? <div className="fetching-bar" role="progressbar" aria-label="Refreshing" /> : <div style={{ height: 2 }} />;
}
