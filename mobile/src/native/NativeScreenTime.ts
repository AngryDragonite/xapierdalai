import type { TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

/**
 * JS spec of the Android `ScreenTime` native module (android/app/src/main/java/com/xapierdalai/screentime).
 *
 * Written in codegen-compatible form. Today the module is served through the new-architecture
 * TurboModule interop layer (no `codegenConfig` needed in package.json). To switch to a codegen'd
 * TurboModule see docs/requests/mobile-features.md.
 *
 * `get` (not `getEnforcing`) on purpose: the module does not exist on iOS (spec §24 – iOS screen time
 * out of scope) and in jest; `src/native/screenTime.ts` handles `null` as "unsupported".
 */

export interface NativeAppUsage {
  packageName: string;
  foregroundMs: number;
  /** null when the event stream looked truncated */
  launches: number | null;
  longestSessionMs: number;
  nightMs: number;
  hourlyMs: number[];
}

export interface NativeDailyUsage {
  dayStart: number;
  dayEnd: number;
  permissionGranted: boolean;
  complete: boolean;
  apps: NativeAppUsage[];
}

export interface Spec extends TurboModule {
  isUsageAccessGranted(): Promise<boolean>;
  openUsageAccessSettings(): Promise<void>;
  listLaunchableApps(): Promise<{ packageName: string; label: string }[]>;
  /** base64 PNG of the launcher icon (no data: prefix), null if not installed */
  getAppIcon(packageName: string, sizePx: number): Promise<string | null>;
  /** periodic WorkManager job running the "ScreenTimeBackgroundSync" headless task (KEEP if already scheduled with this interval) */
  scheduleBackgroundSync(intervalMinutes: number): Promise<void>;
  cancelBackgroundSync(): Promise<void>;
  getDailyUsage(
    dateMillis: number,
    packages: string[],
    sessionGapMs: number,
    retentionDays: number,
  ): Promise<NativeDailyUsage>;
}

export default TurboModuleRegistry.get<Spec>('ScreenTime');
