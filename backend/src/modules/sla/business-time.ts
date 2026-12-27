/**
 * Business-time arithmetic for SLA deadlines.
 *
 * A calendar has a timezone, a weekly pattern (ISO day of week 1 = Monday ..
 * 7 = Sunday) and dated exceptions (holidays or special working days). All
 * instants are UTC `Date`s; working hours are wall-clock times in the
 * calendar's timezone, so DST changes are handled by the timezone database.
 */

export interface CalendarDay {
  isWorkingDay: boolean;
  /** 'HH:MM' or 'HH:MM:SS' */
  start: string | null;
  end: string | null;
}

export interface CalendarConfig {
  timezone: string;
  /** key: ISO day of week 1..7 */
  days: Map<number, CalendarDay>;
  /** key: 'YYYY-MM-DD' */
  exceptions: Map<string, CalendarDay>;
}

const MAX_DAYS_SCANNED = 3700;
const MINUTE = 60_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

function parts(date: Date, timeZone: string) {
  const out: Record<string, number> = {};
  for (const p of formatter(timeZone).formatToParts(date)) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** Offset (ms) of the timezone from UTC at the given instant. */
function offsetMs(date: Date, timeZone: string): number {
  const p = parts(date, timeZone);
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** Wall-clock time in `timeZone` -> UTC instant. */
export function zonedToUtc(
  year: number,
  month: number,
  day: number,
  minutesOfDay: number,
  timeZone: string,
): Date {
  const naive = Date.UTC(year, month - 1, day, 0, minutesOfDay);
  let utc = naive;
  // Two passes settle the offset even right next to a DST transition.
  for (let i = 0; i < 2; i++) {
    utc = naive - offsetMs(new Date(utc), timeZone);
  }
  return new Date(utc);
}

export function minutesOf(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

interface LocalDate {
  year: number;
  month: number;
  day: number;
}

function localDateOf(date: Date, timeZone: string): LocalDate {
  const p = parts(date, timeZone);
  return { year: p.year, month: p.month, day: p.day };
}

function nextDay(d: LocalDate): LocalDate {
  const n = new Date(Date.UTC(d.year, d.month - 1, d.day + 1));
  return {
    year: n.getUTCFullYear(),
    month: n.getUTCMonth() + 1,
    day: n.getUTCDate(),
  };
}

function isoDow(d: LocalDate): number {
  const dow = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  return dow === 0 ? 7 : dow;
}

const dateKey = (d: LocalDate): string =>
  `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.day).padStart(2, '0')}`;

/** Working window of one local day as UTC instants, or null if closed. */
function windowOf(cfg: CalendarConfig, d: LocalDate): [number, number] | null {
  const rule = cfg.exceptions.get(dateKey(d)) ?? cfg.days.get(isoDow(d));
  if (!rule || !rule.isWorkingDay || !rule.start || !rule.end) return null;
  const start = zonedToUtc(
    d.year,
    d.month,
    d.day,
    minutesOf(rule.start),
    cfg.timezone,
  );
  const end = zonedToUtc(
    d.year,
    d.month,
    d.day,
    minutesOf(rule.end),
    cfg.timezone,
  );
  return end > start ? [start.getTime(), end.getTime()] : null;
}

/** The instant `minutes` of working time after `start`. */
export function addBusinessMinutes(
  cfg: CalendarConfig,
  start: Date,
  minutes: number,
): Date {
  if (minutes <= 0) return new Date(start.getTime());
  let remaining = minutes * MINUTE;
  let day = localDateOf(start, cfg.timezone);

  for (let i = 0; i < MAX_DAYS_SCANNED; i++) {
    const window = windowOf(cfg, day);
    if (window) {
      const from = Math.max(window[0], start.getTime());
      if (from < window[1]) {
        const available = window[1] - from;
        if (remaining <= available) return new Date(from + remaining);
        remaining -= available;
      }
    }
    day = nextDay(day);
  }
  throw new Error('The business calendar has no working time');
}

/** Working minutes between two instants (0 if `to` <= `from`). */
export function businessMinutesBetween(
  cfg: CalendarConfig,
  from: Date,
  to: Date,
): number {
  if (to <= from) return 0;
  let total = 0;
  let day = localDateOf(from, cfg.timezone);
  const last = localDateOf(to, cfg.timezone);
  const lastKey = dateKey(last);

  for (let i = 0; i < MAX_DAYS_SCANNED; i++) {
    const window = windowOf(cfg, day);
    if (window) {
      const s = Math.max(window[0], from.getTime());
      const e = Math.min(window[1], to.getTime());
      if (e > s) total += e - s;
    }
    if (dateKey(day) === lastKey) break;
    day = nextDay(day);
  }
  return Math.floor(total / MINUTE);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}
