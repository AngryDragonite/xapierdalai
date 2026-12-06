/**
 * Thin, crash-safe wrapper over mobile-features' native module (src/native/screenTime.ts – not owned here).
 * Every call is guarded so a missing/failed native module never breaks onboarding or settings.
 */
import * as native from '../native/screenTime';

export async function isUsageAccessGranted(): Promise<boolean> {
  try {
    return await native.isUsageAccessGranted();
  } catch {
    return false;
  }
}
export async function openUsageAccessSettings(): Promise<boolean> {
  try {
    await native.openUsageAccessSettings();
    return true;
  } catch {
    return false;
  }
}
export async function listLaunchableApps(): Promise<{ packageName: string; label: string }[]> {
  try {
    return await native.listLaunchableApps();
  } catch {
    return [];
  }
}
export async function syncScreenTimeNow(): Promise<void> {
  try {
    await native.syncScreenTimeNow();
  } catch {
    /* best effort */
  }
}

/** Turns the Android background (WorkManager) sync on/off. Never throws. */
export function setBackgroundSyncEnabled(enabled: boolean): Promise<void> {
  return native.setBackgroundSyncEnabled(enabled).catch(() => undefined);
}

/** Starts mobile-features' foreground auto-sync; returns unsubscribe. Never throws. */
export function startScreenTimeAutoSync(getConsent: () => boolean | undefined): () => void {
  try {
    return native.startScreenTimeAutoSync(getConsent);
  } catch {
    return () => {};
  }
}
