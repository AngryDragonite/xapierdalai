/** Formatting helpers (pure). */
export function formatDuration(ms: number): string {
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Percent change vs previous; null when no comparison is possible. */
export function percentChange(current: number, previous: number | null): number | null {
  if (previous == null || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function formatDate(iso: string): string {
  // YYYY-MM-DD or ISO → DD.MM
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}.${m[2]}` : iso;
}

export function isCurrentPeriod(periodStart: string, periodEnd: string, now = new Date()): boolean {
  const pad = (n: number) => (n < 10 ? '0' + n : String(n));
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return periodStart.slice(0, 10) <= today && today <= periodEnd.slice(0, 10);
}
