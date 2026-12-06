import type { DataCompleteness, ScreenTimeUploadDto } from '../shared';
import { PROVISIONAL_SCREEN_TIME_TOLERANCE_MS } from './screen-time.constants';

const HOUR_MS = 3_600_000;

export interface UploadValidationContext {
  /** ms of the local day that elapsed so far (whole day length for past days) */
  elapsedMs: number;
}

export interface UploadValidationResult {
  /** hard errors → upload rejected */
  errors: string[];
  /** suspicious but possible → accepted + anomaly flagged (never punished, spec §19.4) */
  anomalies: { type: string; details: Record<string, unknown> }[];
}

/** Pure validation of one upload (date range checks are done by the caller). */
export function validateUpload(dto: Pick<ScreenTimeUploadDto, 'apps' | 'date'>, ctx: UploadValidationContext): UploadValidationResult {
  const errors: string[] = [];
  const anomalies: UploadValidationResult['anomalies'] = [];
  const tol = PROVISIONAL_SCREEN_TIME_TOLERANCE_MS;
  const seen = new Set<string>();
  let total = 0;
  for (const a of dto.apps) {
    if (seen.has(a.packageName)) errors.push(`${a.packageName}: duplicate package`);
    seen.add(a.packageName);
    if (a.hourlyMs.length !== 24) errors.push(`${a.packageName}: hourlyMs must have 24 values`);
    if (a.hourlyMs.some((h) => !Number.isFinite(h) || h < 0 || h > HOUR_MS + tol)) errors.push(`${a.packageName}: hourly value out of range`);
    if (a.foregroundMs > ctx.elapsedMs + tol) {
      errors.push(`${a.packageName}: foregroundMs exceeds the elapsed time of the day`);
      anomalies.push({ type: 'IMPOSSIBLE_SCREEN_TIME', details: { date: dto.date, packageName: a.packageName, foregroundMs: a.foregroundMs, elapsedMs: ctx.elapsedMs } });
    }
    const hourlySum = a.hourlyMs.reduce((s, h) => s + h, 0);
    if (hourlySum > a.foregroundMs + tol) errors.push(`${a.packageName}: hourly sum exceeds foregroundMs`);
    if (a.longestSessionMs > a.foregroundMs + tol) errors.push(`${a.packageName}: longestSessionMs exceeds foregroundMs`);
    if (a.nightMs > a.foregroundMs + tol) errors.push(`${a.packageName}: nightMs exceeds foregroundMs`);
    if (a.launches !== null && a.launches < 0) errors.push(`${a.packageName}: launches must be >= 0`);
    total += a.foregroundMs;
  }
  // only one app is in the foreground at a time; split-screen makes it possible, so only flag
  if (total > ctx.elapsedMs + tol) anomalies.push({ type: 'SCREEN_TIME_TOTAL_EXCEEDS_DAY', details: { date: dto.date, totalMs: total, elapsedMs: ctx.elapsedMs } });
  return { errors, anomalies };
}

export interface SyncState {
  permissionGranted: boolean;
  complete: boolean;
}

/**
 * Completeness of one day across devices (spec §19.3: 0 minutes ≠ no data).
 * TODO(spec §10): multi-device – a day is COMPLETE when ANY device reported complete data.
 */
export function dayCompleteness(syncs: SyncState[], trackingConsent: boolean): DataCompleteness {
  if (!syncs.length) return trackingConsent ? 'MISSING' : 'NO_PERMISSION';
  const granted = syncs.filter((s) => s.permissionGranted);
  if (!granted.length) return 'NO_PERMISSION';
  return granted.some((s) => s.complete) ? 'COMPLETE' : 'PARTIAL';
}

/** Aggregate over several days. */
export function rangeCompleteness(days: DataCompleteness[]): DataCompleteness {
  if (!days.length) return 'MISSING';
  if (days.every((d) => d === 'COMPLETE')) return 'COMPLETE';
  if (days.every((d) => d === 'NO_PERMISSION')) return 'NO_PERMISSION';
  if (days.every((d) => d === 'MISSING' || d === 'NO_PERMISSION')) return 'MISSING';
  return 'PARTIAL';
}
