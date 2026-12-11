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
 * Sync strategy (provisional, TODO(spec §10 "interwały")):
 *  - foreground: on app start, every return to foreground, on entering the Screen Time tab and every
 *    few minutes while the app is open (all throttled); listeners get notified so screens refresh;
 *  - background: Android WorkManager (ScreenTimeSyncWorker) runs this same sync as the headless JS task
 *    "ScreenTimeBackgroundSync" (registered in index.js), so token refresh stays in one place.
 * Android usage events are kept by the OS only for a few days, so missed days are backfilled on the next
 * sync while the OS still has them.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Platform } from 'react-native';
import type { AppStateStatus } from 'react-native';
import { api } from '../api/client';
import type { MeDto, MonitoredAppDto, ScreenTimeUploadDto, DataCompleteness } from '../shared';
import NativeScreenTime from './NativeScreenTime';
import {
  PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS,
  PROVISIONAL_BACKGROUND_SYNC_INTERVAL_MIN,
  PROVISIONAL_FOREGROUND_SYNC_INTERVAL_MS,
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

/** In-flight/finished icon lookups shared by every AppIcon on screen (JS-side cache over the native one). */
const iconMemo = new Map<string, Promise<string | null>>();

/** "data:image/png;base64,…" for an installed app's launcher icon, or null (iOS, jest, not installed). */
export function getAppIconUri(packageName: string, sizePx = 96): Promise<string | null> {
  const mod = NativeScreenTime;
  if (!isScreenTimeSupported() || !mod || typeof mod.getAppIcon !== 'function') return Promise.resolve(null);
  const key = `${packageName}@${sizePx}`;
  let p = iconMemo.get(key);
  if (!p) {
    p = mod
      .getAppIcon(packageName, sizePx)
      .then(b64 => (b64 ? `data:image/png;base64,${b64}` : null))
      .catch(() => null);
    iconMemo.set(key, p);
  }
  return p;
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

const syncListeners = new Set<(r: SyncResult) => void>();
/** Called after every successful sync (manual, automatic or background-in-process). Returns unsubscribe. */
export function onScreenTimeSynced(listener: (r: SyncResult) => void): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

/** Contract function: collect + upload today and missing past days. Errors propagate (ApiError). */
export async function syncScreenTimeNow(options?: SyncOptions): Promise<void> {
  await syncScreenTimeDetailed(options);
}

export function syncScreenTimeDetailed(options: SyncOptions = {}): Promise<SyncResult> {
  if (!inFlight) {
    inFlight = doSync(options)
      .then(r => {
        lastAutoSync = Date.now();
        if (!r.skipped) syncListeners.forEach(l => l(r));
        return r;
      })
      .finally(() => {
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
let lastAutoSync = 0;
let autoConsent: (() => boolean | undefined) | undefined;

/**
 * Throttled, silent sync (errors swallowed – the Screen Time screen shows errors on manual sync).
 * Used by auto-sync triggers and by screens on focus.
 */
export function requestScreenTimeSync(getConsent: (() => boolean | undefined) | undefined = autoConsent): void {
  if (!isScreenTimeSupported() || inFlight) return;
  if (Date.now() - lastAutoSync < PROVISIONAL_AUTO_SYNC_MIN_INTERVAL_MS) return;
  lastAutoSync = Date.now();
  syncScreenTimeDetailed({ trackingConsent: getConsent?.() }).catch(() => {
    lastAutoSync = 0;
  });
}

/** Test helper. */
export function __resetAutoSyncThrottle() {
  lastAutoSync = 0;
}

/**
 * Starts automatic foreground sync: immediately, on every return to foreground and periodically while
 * the app stays open. Also (re)schedules the Android background worker. Returns an unsubscribe function.
 * `getConsent` lets the caller pass the current settings without an extra /me request.
 */
export function startScreenTimeAutoSync(getConsent?: () => boolean | undefined): () => void {
  if (!isScreenTimeSupported()) return () => {};
  autoConsent = getConsent;
  let timer: ReturnType<typeof setInterval> | null = null;
  const startTimer = () => {
    if (!timer) timer = setInterval(() => requestScreenTimeSync(getConsent), PROVISIONAL_FOREGROUND_SYNC_INTERVAL_MS);
  };
  const stopTimer = () => {
    if (timer) clearInterval(timer);
    timer = null;
  };
  requestScreenTimeSync(getConsent);
  startTimer();
  const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
    if (s === 'active') {
      requestScreenTimeSync(getConsent);
      startTimer();
    } else stopTimer();
  });
  return () => {
    stopTimer();
    sub.remove();
    if (autoConsent === getConsent) autoConsent = undefined;
  };
}

/** Enables/disables the periodic Android background sync (WorkManager). Never throws. */
export async function setBackgroundSyncEnabled(enabled: boolean): Promise<void> {
  const mod = NativeScreenTime;
  if (!isScreenTimeSupported() || !mod || typeof mod.scheduleBackgroundSync !== 'function') return;
  try {
    if (enabled) await mod.scheduleBackgroundSync(PROVISIONAL_BACKGROUND_SYNC_INTERVAL_MIN);
    else await mod.cancelBackgroundSync();
  } catch {
    /* best effort */
  }
}

/**
 * Headless JS task body (WorkManager → ScreenTimeSyncWorker → "ScreenTimeBackgroundSync").
 * Skips when logged out; consent is read from /me inside the sync.
 */
export async function runBackgroundSync(): Promise<void> {
  const token = await AsyncStorage.getItem('xap.accessToken');
  const refresh = await AsyncStorage.getItem('xap.refreshToken');
  if (!token && !refresh) return;
  try {
    await syncScreenTimeDetailed();
  } catch {
    /* retried on the next period */
  }
}
