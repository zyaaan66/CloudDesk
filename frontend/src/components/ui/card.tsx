"use client";

import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "@/lib/format";

export function PageMotion({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="page-content"
    >
      {children}
    </motion.div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function SectionCard({
  children,
  className = "",
  title,
  action,
}: {
  children: ReactNode;
  className?: string;
  title?: string;
  action?: ReactNode;
}) {
  return (
    <section className={cx("card", className)}>
      {(title || action) && (
        <div className="card-heading">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  change,
  icon: Icon,
  tone,
  trend,
}: {
  label: string;
  value: string;
  change: string;
  icon: LucideIcon;
  tone: string;
  trend?: "up" | "down";
}) {
  return (
    <motion.div whileHover={{ y: -3 }} className="kpi-card">
      <div className={cx("kpi-icon", tone)}>
        <Icon size={19} />
      </div>
      <div className="kpi-info">
        <span>{label}</span>
        <strong>{value}</strong>
        <small className={trend === "down" ? "negative" : ""}>
          {trend === "down" ? <ArrowDownRight size={13} /> : <ArrowUpRight size={13} />}
          {change}
        </small>
      </div>
      <div className="kpi-spark">
        <span /><span /><span /><span /><span /><span />
      </div>
    </motion.div>
  );
}

export function Donut({
  value,
  label,
  color = "#0EA5E9",
}: {
  value: number;
  label: string;
  color?: string;
}) {
  const safe = Math.max(0, Math.min(100, value));
  return (
    <div className="donut-wrap">
      <div
        className="donut"
        style={{ background: `conic-gradient(${color} ${safe * 3.6}deg, #edf3ef 0deg)` }}
      >
        <div>
          <strong>{safe}%</strong>
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}

export function ProgressBar({ value }: { value: number }) {
  return (
    <div className="progress">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}
