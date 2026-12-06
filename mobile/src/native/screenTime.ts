/**
 * Public screen-time API (contract in docs/AGENTS.md – mobile-core calls these from onboarding/settings).
 *
 *   isUsageAccessGranted(): Promise<boolean>
 *   openUsageAccessSettings(): Promise<void>
 *   listLaunchableApps(): Promise<{packageName,label}[]>
 *   syncScreenTimeNow(): Promise<void>
 *
 * Extras: syncScreenTimeDetailed() (result for UI), startScreenTimeAutoSync() (AppState listener),
 * isScreenTimeSupported().
 *
 * Android only. On iOS everything is a safe no-op – TODO(spec §24): full iOS screen time is out of scope.
 *
 * Background strategy (provisional, TODO(spec §10 "interwały")): sync on app start + every return to
 * foreground (throttled) + manual/pull-to-refresh. Android usage events are kept by the OS only for a
 * few days, so missed days are backfilled on the next sync while the OS still has them. Real periodic
 * background sync needs WorkManager (androidx.work + headless JS or native uploader) → requested in
 * docs/requests/mobile-features.md.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { api } from '../api/client';
import type { MeDto, MonitoredAppDto, ScreenTimeUploadDto, DataCompleteness } from '../shared';
import NativeScreenTime from './NativeScreenTime';
import {
  PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS,
  PROVISIONAL_BACKFILL_DAYS,
  PROVISIONAL_OS_EVENT_RETENTION_DAYS,
  PROVISIONAL_SESSION_GAP_MS,
} from '../features/config';

export const STORAGE_KEYS = {
  deviceId: 'xap.screenTime.deviceId',
  /** JSON string[] of YYYY-MM-DD past days already uploaded with complete=true */
  syncedDays: 'xap.screenTime.syncedDays',
  lastSyncAt: 'xap.screenTime.lastSyncAt',
} as const;

export function isScreenTimeSupported(): boolean {
  return Platform.OS === 'android' && NativeScreenTime != null;
}

export async function isUsageAccessGranted(): Promise<boolean> {
  if (!isScreenTimeSupported()) return false;
  try {
    return await NativeScreenTime!.isUsageAccessGranted();
  } catch {
    return false;
  }
}

export async function openUsageAccessSettings(): Promise<void> {
  if (!isScreenTimeSupported()) return;
  await NativeScreenTime!.openUsageAccessSettings();
}

export async function listLaunchableApps(): Promise<{ packageName: string; label: string }[]> {
  if (!isScreenTimeSupported()) return [];
  return NativeScreenTime!.listLaunchableApps();
}

// ───────────────────────── date helpers (local time)

const pad = (n: number) => (n < 10 ? '0' + n : String(n));
export function localDateString(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
/** Noon of the day `daysAgo` days before `now` – noon avoids DST edge cases. */
export function dayAt(now: Date, daysAgo: number): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, 12, 0, 0, 0);
}

/**
 * Days to collect: today always (data grows during the day) + past days within the backfill window
 * that were not yet uploaded as complete. Oldest first.
 */
export function pickDaysToSync(now: Date, syncedDays: string[], backfillDays = PROVISIONAL_BACKFILL_DAYS): Date[] {
  const done = new Set(syncedDays);
  const out: Date[] = [];
  for (let i = backfillDays; i >= 1; i--) {
    const d = dayAt(now, i);
    if (!done.has(localDateString(d))) out.push(d);
  }
  out.push(dayAt(now, 0));
  return out;
}

// ───────────────────────── device id

function randomId(): string {
  // UUID v4 shape; not cryptographic – only identifies this install for multi-device merging (spec §10 TODO).
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export async function getDeviceId(): Promise<string> {
  const existing = await AsyncStorage.getItem(STORAGE_KEYS.deviceId);
  if (existing) return existing;
  const id = randomId();
  await AsyncStorage.setItem(STORAGE_KEYS.deviceId, id);
  return id;
}

async function readSyncedDays(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.syncedDays);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

// ───────────────────────── sync

export type SyncSkipReason = 'UNSUPPORTED' | 'NO_CONSENT';
export interface SyncResult {
  skipped: SyncSkipReason | null;
  permissionGranted: boolean;
  uploaded: { date: string; complete: boolean; completeness: DataCompleteness | null }[];
}

export interface SyncOptions {
  /** pass when known (e.g. from useSession) to avoid fetching /me */
  trackingConsent?: boolean;
  now?: Date;
}

let inFlight: Promise<SyncResult> | null = null;

/** Contract function: collect + upload today and missing past days. Errors propagate (ApiError). */
export async function syncScreenTimeNow(options?: SyncOptions): Promise<void> {
  await syncScreenTimeDetailed(options);
}

export function syncScreenTimeDetailed(options: SyncOptions = {}): Promise<SyncResult> {
  if (!inFlight) {
    inFlight = doSync(options).finally(() => {
      inFlight = null;
    });
  }
  return inFlight;
}

async function doSync(options: SyncOptions): Promise<SyncResult> {
  const result: SyncResult = { skipped: null, permissionGranted: false, uploaded: [] };
  if (!isScreenTimeSupported()) return { ...result, skipped: 'UNSUPPORTED' };

  const consent = options.trackingConsent ?? (await api.get<MeDto>('/me')).settings.trackingConsent;
  if (!consent) return { ...result, skipped: 'NO_CONSENT' };

  const now = options.now ?? new Date();
  const deviceId = await getDeviceId();
  const granted = await isUsageAccessGranted();
  result.permissionGranted = granted;

  if (!granted) {
    // Permission revoked/not granted while consent is on → tell backend so the day is NO_PERMISSION
    // (spec §19.3: missing access ≠ 0 minutes).
    const body: ScreenTimeUploadDto = {
      deviceId,
      date: localDateString(now),
      permissionGranted: false,
      collectedAt: now.toISOString(),
      complete: false,
      apps: [],
    };
    const res = await api.post<{ accepted: boolean; completeness: DataCompleteness }>('/screen-time/upload', body);
    result.uploaded.push({ date: body.date, complete: false, completeness: res?.completeness ?? null });
    return result;
  }

  const monitored = await api.get<MonitoredAppDto[]>('/screen-time/apps');
  const packages = (monitored ?? []).map(a => a.packageName);
  const synced = await readSyncedDays();
  const today = localDateString(now);
  const days = pickDaysToSync(now, synced);
  const newlySynced: string[] = [];

  for (const day of days) {
    const date = localDateString(day);
    const usage = await NativeScreenTime!.getDailyUsage(
      day.getTime(),
      packages,
      PROVISIONAL_SESSION_GAP_MS,
      PROVISIONAL_OS_EVENT_RETENTION_DAYS,
    );
    const body: ScreenTimeUploadDto = {
      deviceId,
      date,
      permissionGranted: usage.permissionGranted,
      collectedAt: new Date().toISOString(),
      complete: usage.complete,
      apps: usage.apps.map(a => ({
        packageName: a.packageName,
        foregroundMs: Math.round(a.foregroundMs),
        launches: a.launches,
        longestSessionMs: Math.round(a.longestSessionMs),
        nightMs: Math.round(a.nightMs),
        hourlyMs: a.hourlyMs.map(Math.round),
      })),
    };
    const res = await api.post<{ accepted: boolean; completeness: DataCompleteness }>('/screen-time/upload', body);
    result.uploaded.push({ date, complete: usage.complete, completeness: res?.completeness ?? null });
    // Past days are final once complete; incomplete ones are retried while inside the backfill window.
    if (date !== today && usage.complete && res?.accepted !== false) newlySynced.push(date);
  }

  const windowStart = localDateString(dayAt(now, PROVISIONAL_BACKFILL_DAYS));
  const keep = [...synced, ...newlySynced].filter((d, i, arr) => d >= windowStart && arr.indexOf(d) === i);
  await AsyncStorage.setItem(STORAGE_KEYS.syncedDays, JSON.stringify(keep));
  await AsyncStorage.setItem(STORAGE_KEYS.lastSyncAt, now.toISOString());
  return result;
}

/**
 * Starts automatic sync: immediately + whenever the app returns to foreground (throttled).
 * Returns an unsubscribe function. mobile-core: call once after login (e.g. in the authed root).
 * `getConsent` lets the caller pass the current settings without an extra /me request.
 */
export function startScreenTimeAutoSync(getConsent?: () => boolean | undefined): () => void {
  if (!isScreenTimeSupported()) return () => {};
  let last = 0;
  const run = () => {
    if (Date.now() - last < PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS) return;
    last = Date.now();
    syncScreenTimeDetailed({ trackingConsent: getConsent?.() }).catch(() => {
      // Silent in background; the Screen Time screen shows errors on manual sync.
      last = 0;
    });
  };
  run();
  const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
    if (s === 'active') run();
  });
  return () => sub.remove();
}
