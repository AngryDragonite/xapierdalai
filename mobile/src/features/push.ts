/**
 * Push notification tap routing (spec §9, §17).
 *
 * Usage (mobile-core, after NavigationContainer is ready):
 *
 *   import { createNavigationContainerRef } from '@react-navigation/native';
 *   import { registerPushTapRouting } from './src/features/push';
 *   export const navRef = createNavigationContainerRef();
 *   <NavigationContainer ref={navRef} onReady={() => { unsub = registerPushTapRouting(navRef); }}>
 *   // call unsub() on sign-out / unmount
 *
 * Payload contract (FCM `data`, set by backend-ai NotificationsService):
 *   { type: 'REPORT', reportId }  → ReportDetail {reportId}   (fallback: Reports list)
 *   { type: 'TAUNT', tauntId? }   → Social (taunts section)
 *   anything else                 → ignored (returns false) – mobile-core may route it itself
 * Route names come from ./routes.ts (override via `routes` argument if mobile-core uses others).
 */
import { getInitialNotification, getMessaging, onNotificationOpenedApp } from '@react-native-firebase/messaging';
import { ROUTES } from './routes';

/** Minimal shape of a navigation ref (react-navigation's NavigationContainerRef satisfies it). */
export interface NavRefLike {
  isReady(): boolean;
  navigate(...args: any[]): void;
}

export type PushData = Record<string, unknown> | undefined | null;

/** Pure routing: returns true when handled. Exported for tests and for mobile-core's own handlers. */
export function routeNotification(navRef: NavRefLike, data: PushData, routes: Partial<typeof ROUTES> = {}): boolean {
  const r = { ...ROUTES, ...routes };
  if (!data || !navRef.isReady()) return false;
  const type = typeof data.type === 'string' ? data.type.toUpperCase() : '';
  switch (type) {
    case 'REPORT':
    case 'WEEKLY_REPORT': {
      const reportId = typeof data.reportId === 'string' ? data.reportId : null;
      if (reportId) navRef.navigate(r.ReportDetail, { reportId });
      else navRef.navigate(r.Reports);
      return true;
    }
    case 'TAUNT':
      navRef.navigate(r.Social, { section: 'taunts' });
      return true;
    default:
      return false;
  }
}

/**
 * Subscribes to notification taps (background → foreground) and handles the notification that
 * opened the app from quit state. Returns an unsubscribe function.
 */
export function registerPushTapRouting(navRef: NavRefLike, routes?: Partial<typeof ROUTES>): () => void {
  let unsub: () => void = () => {};
  try {
    const m = getMessaging();
    unsub = onNotificationOpenedApp(m, msg => {
      routeNotification(navRef, msg?.data as PushData, routes);
    });
    getInitialNotification(m)
      .then(msg => {
        if (msg) routeNotification(navRef, msg.data as PushData, routes);
      })
      .catch(() => {});
  } catch {
    // Firebase not configured (e.g. no google-services.json in dev) – routing simply disabled.
  }
  return () => unsub();
}
