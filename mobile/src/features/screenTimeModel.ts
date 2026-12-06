import type { ScreenTimeSummaryDto } from '../shared';

export interface AppAggregate {
  packageName: string;
  label: string;
  foregroundMs: number;
  /** null if any day lacked reliable launch data */
  launches: number | null;
  limitMinutes: number | null;
}

/** Sums per-app usage over all days of a summary (pure; sorted by usage desc). */
export function aggregateApps(summary: ScreenTimeSummaryDto): AppAggregate[] {
  const map = new Map<string, AppAggregate>();
  for (const day of summary.days) {
    for (const a of day.apps) {
      const cur = map.get(a.packageName);
      if (!cur) {
        map.set(a.packageName, { packageName: a.packageName, label: a.label, foregroundMs: a.foregroundMs, launches: a.launches, limitMinutes: a.limitMinutes });
      } else {
        cur.foregroundMs += a.foregroundMs;
        cur.launches = cur.launches == null || a.launches == null ? null : cur.launches + a.launches;
        cur.limitMinutes = a.limitMinutes ?? cur.limitMinutes;
      }
    }
  }
  return [...map.values()].sort((x, y) => y.foregroundMs - x.foregroundMs);
}

/** Validates the limit text field: '' → null, else integer 1..1440. Returns undefined when invalid. */
export function parseLimit(text: string): number | null | undefined {
  const t = text.trim();
  if (t === '') return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = parseInt(t, 10);
  return n >= 1 && n <= 1440 ? n : undefined;
}
