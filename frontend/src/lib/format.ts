import { format, formatDistanceToNowStrict, isToday, isYesterday } from "date-fns";

/**
 * Parses an API timestamp. Most endpoints return ISO 8601, but a few raw-SQL
 * endpoints (dashboard recent activities, reports) return Postgres text such
 * as "2026-12-20 14:25:50.319594+00", which Safari and older engines reject.
 */
export function parseApiDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  let text = value.trim();
  if (/^\d{4}-\d{2}-\d{2} /.test(text)) text = text.replace(" ", "T");
  text = text.replace(/([+-]\d{2})$/, "$1:00");
  text = text.replace(/(\.\d{3})\d+/, "$1");
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "Today, 09:42", "Yesterday, 16:30" or "17 Jun, 11:20". */
export function formatDateTime(value: string | null | undefined): string {
  const date = parseApiDate(value);
  if (!date) return "—";
  if (isToday(date)) return `Today, ${format(date, "HH:mm")}`;
  if (isYesterday(date)) return `Yesterday, ${format(date, "HH:mm")}`;
  return format(date, "d MMM yyyy, HH:mm");
}

export function formatDate(value: string | null | undefined): string {
  const date = parseApiDate(value);
  return date ? format(date, "d MMM yyyy") : "—";
}

export function formatRelative(value: string | null | undefined): string {
  const date = parseApiDate(value);
  return date ? `${formatDistanceToNowStrict(date)} ago` : "—";
}

/** Minutes → "15 min", "4 hours", "2 days" (business minutes from the API). */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 60 * 24 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} ${hours === 1 ? "hour" : "hours"}`;
  }
  if (minutes % (60 * 24) === 0) {
    const days = minutes / (60 * 24);
    return `${days} ${days === 1 ? "day" : "days"}`;
  }
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} hours`;
}

export function initialsOf(name: string | null | undefined): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

const AVATAR_COLORS = [
  "bg-emerald-100 text-emerald-700",
  "bg-blue-100 text-blue-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-sky-100 text-sky-700",
  "bg-violet-100 text-violet-700",
] as const;

/** Stable colour per person id (presentation only). */
export function avatarColor(seed: number | string): string {
  const n = typeof seed === "number" ? seed : [...seed].reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[Math.abs(n) % AVATAR_COLORS.length];
}

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? "—" : `${value}%`;
}
