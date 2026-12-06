/**
 * Pure calendar / timezone helpers (no dependencies – Intl only).
 * A "DateKey" is a local calendar date `YYYY-MM-DD`. Prisma `@db.Date` columns are stored as UTC midnight of that key.
 */
import type { Period } from '../shared';

export type DateKey = string;

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const fmtCache = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length === 0 || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidDateKey(s: unknown): s is DateKey {
  if (typeof s !== 'string' || !DATE_KEY_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(instant: Date, tz: string): ZonedParts {
  const parts = formatter(tz).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { year: get('year'), month: get('month'), day: get('day'), hour: get('hour') % 24, minute: get('minute'), second: get('second') };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function localDateKey(instant: Date, tz: string): DateKey {
  const p = zonedParts(instant, tz);
  return `${pad(p.year, 4)}-${pad(p.month)}-${pad(p.day)}`;
}

/** minutes since local midnight */
export function localMinuteOfDay(instant: Date, tz: string): number {
  const p = zonedParts(instant, tz);
  return p.hour * 60 + p.minute;
}

/** offset (local − UTC) in ms at that instant */
export function tzOffsetMs(instant: Date, tz: string): number {
  const p = zonedParts(instant, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** The instant when the local day `key` starts in `tz` (DST-safe). */
export function startOfLocalDay(key: DateKey, tz: string): Date {
  const guess = Date.parse(`${key}T00:00:00Z`);
  let ts = guess - tzOffsetMs(new Date(guess), tz);
  // second pass handles offset changes between guess and result
  ts = guess - tzOffsetMs(new Date(ts), tz);
  return new Date(ts);
}

/** Length of local day `key` in ms (23h / 25h on DST change days). */
export function localDayLengthMs(key: DateKey, tz: string): number {
  return startOfLocalDay(addDays(key, 1), tz).getTime() - startOfLocalDay(key, tz).getTime();
}

export function keyToDate(key: DateKey): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function dateToKey(d: Date): DateKey {
  return d.toISOString().slice(0, 10);
}

export function addDays(key: DateKey, n: number): DateKey {
  return dateToKey(new Date(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS));
}

/** b − a in whole days */
export function diffDays(a: DateKey, b: DateKey): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

/** 0 = Sunday … 6 = Saturday */
export function weekdayOf(key: DateKey): number {
  return new Date(`${key}T00:00:00Z`).getUTCDay();
}

export function eachDay(from: DateKey, to: DateKey): DateKey[] {
  const out: DateKey[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

export interface PeriodBounds {
  start: DateKey;
  /** inclusive */
  end: DateKey;
}

/** Accounting period containing `key`. Weeks start on Monday. */
export function periodBounds(period: Period, key: DateKey): PeriodBounds {
  if (period === 'DAY') return { start: key, end: key };
  if (period === 'WEEK') {
    const wd = weekdayOf(key);
    const start = addDays(key, -((wd + 6) % 7));
    return { start, end: addDays(start, 6) };
  }
  const [y, m] = key.split('-').map(Number);
  const start = `${pad(y, 4)}-${pad(m)}-01`;
  const nextMonth = m === 12 ? `${pad(y + 1, 4)}-01-01` : `${pad(y, 4)}-${pad(m + 1)}-01`;
  return { start, end: addDays(nextMonth, -1) };
}

/** The period immediately before the one containing `key`. */
export function previousPeriodBounds(period: Period, key: DateKey): PeriodBounds {
  return periodBounds(period, addDays(periodBounds(period, key).start, -1));
}
