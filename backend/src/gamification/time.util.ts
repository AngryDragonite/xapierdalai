/**
 * Timezone-aware day/period keys for gamification (daily cap, streaks).
 *
 * All keys are computed in the USER's timezone (UserSettings.timezone) via Intl, so DST is handled by the
 * platform tz database. TODO(spec §13 "strefy czasowe/DST"): behaviour when the user CHANGES timezone is
 * undecided – keys already stored stay as they were; a day may be shorter/longer around the switch.
 */

export const DEFAULT_TZ = 'Europe/Warsaw';

const fmtCache = new Map<string, Intl.DateTimeFormat>();
function formatter(tz: string): Intl.DateTimeFormat {
  let f = fmtCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    fmtCache.set(tz, f);
  }
  return f;
}

export function safeTz(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  try {
    formatter(tz);
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

function parts(date: Date, tz: string) {
  const p: Record<string, number> = {};
  for (const part of formatter(safeTz(tz)).formatToParts(date)) {
    if (part.type !== 'literal') p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour === 24 ? 0 : p.hour, minute: p.minute, second: p.second };
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** YYYY-MM-DD of `date` in tz. */
export function dayKey(date: Date, tz: string): string {
  const p = parts(date, tz);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Local hour 0–23 of `date` in tz. */
export function localHour(date: Date, tz: string): number {
  return parts(date, tz).hour;
}

/** Calendar arithmetic on day keys (tz-independent). */
export function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Day key → Date at UTC midnight (matches Prisma @db.Date values). */
export function keyToDate(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

/** 0 = Sunday … 6 = Saturday (same convention as Goal.restWeekdays). */
export function weekdayOfKey(key: string): number {
  return keyToDate(key).getUTCDay();
}

/** ISO week key, e.g. 2026-W49 (ISO week-year). */
export function isoWeekKey(key: string): string {
  const d = keyToDate(key);
  const dow = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dow); // Thursday of this week
  const year = d.getUTCFullYear();
  const jan1 = Date.UTC(year, 0, 1);
  const week = Math.ceil(((d.getTime() - jan1) / 86_400_000 + 1) / 7);
  return `${year}-W${pad(week)}`;
}

export function monthKey(key: string): string {
  return key.slice(0, 7);
}

export type PeriodKind = 'DAY' | 'WEEK' | 'MONTH';

/** Period key of a local day for the given period kind. Keys of one kind sort lexicographically = chronologically. */
export function periodKey(key: string, period: PeriodKind): string {
  if (period === 'WEEK') return isoWeekKey(key);
  if (period === 'MONTH') return monthKey(key);
  return key;
}

/** Period key of the period immediately preceding the one containing `key`. */
export function previousPeriodKey(key: string, period: PeriodKind): string {
  if (period === 'WEEK') return isoWeekKey(addDays(key, -7));
  if (period === 'MONTH') {
    const [y, m] = key.split('-').map(Number);
    return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
  }
  return addDays(key, -1);
}

/** UTC instant of local midnight starting the day `key` in tz (DST-safe via offset probing). */
export function localMidnightUtc(key: string, tz: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  let guess = Date.UTC(y, m - 1, d);
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(guess), tz);
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    const diff = asUtc - Date.UTC(y, m - 1, d);
    if (diff === 0) break;
    guess -= diff;
  }
  return new Date(guess);
}

/** [start, end) UTC range of the local day `key` in tz. */
export function dayRangeUtc(key: string, tz: string): { start: Date; end: Date } {
  return { start: localMidnightUtc(key, tz), end: localMidnightUtc(addDays(key, 1), tz) };
}
