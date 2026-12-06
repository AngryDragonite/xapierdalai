/** Pure date helpers (no deps). Date keys are 'YYYY-MM-DD'. */
import { DEFAULT_TIMEZONE } from './social.config';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_KEY_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

function safeTz(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

/** Local calendar date of an instant in a timezone. */
export function localDateKey(instant: Date, tz: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: safeTz(tz), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
  const get = (t: string) => parts.find((p) => p.type === t)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Offset (ms) of tz vs UTC at the given instant. */
function tzOffsetMs(instant: Date, tz: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz(tz),
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const n = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/** UTC instant of local midnight starting the given date in tz (DST-safe enough for midnight). */
export function zonedStartOfDay(dateKey: string, tz: string): Date {
  const guess = Date.parse(`${dateKey}T00:00:00Z`);
  let result = guess - tzOffsetMs(new Date(guess), tz);
  result = guess - tzOffsetMs(new Date(result), tz);
  return new Date(result);
}

export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week containing dateKey. */
export function mondayOf(dateKey: string): string {
  const dow = new Date(`${dateKey}T00:00:00Z`).getUTCDay(); // 0=Sun
  return addDays(dateKey, dow === 0 ? -6 : 1 - dow);
}

export function isMonday(dateKey: string): boolean {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay() === 1;
}

/** Date key → JS Date at UTC midnight (how Prisma represents @db.Date). */
export function dateKeyToDbDate(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00Z`);
}

export function dbDateToKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export interface Period {
  /** Monday */
  startKey: string;
  /** Sunday */
  endKey: string;
  /** inclusive instant */
  startInstant: Date;
  /** exclusive instant (next Monday 00:00 local) */
  endInstant: Date;
}

/** Week Monday..Sunday in tz. */
export function weekPeriod(mondayKey: string, tz: string): Period {
  const endKey = addDays(mondayKey, 6);
  return {
    startKey: mondayKey,
    endKey,
    startInstant: zonedStartOfDay(mondayKey, tz),
    endInstant: zonedStartOfDay(addDays(mondayKey, 7), tz),
  };
}

export function dateKeysBetween(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  for (let k = startKey; k <= endKey; k = addDays(k, 1)) out.push(k);
  return out;
}
