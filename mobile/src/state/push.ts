import { PermissionsAndroid, Platform } from 'react-native';
import { api } from '../api/client';

/**
 * Requests notification permission and registers the FCM token (POST /me/device-tokens).
 * Fully guarded: google-services.json / Firebase config is still TODO, so any failure is swallowed.
 * TODO(spec §9): token refresh listener (messaging.onTokenRefresh) once Firebase is configured.
 */
export async function registerForPush(): Promise<'registered' | 'denied' | 'unavailable'> {
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (r !== PermissionsAndroid.RESULTS.GRANTED) return 'denied';
    }
    // required lazily so a missing native Firebase setup cannot crash app start
    const m = require('@react-native-firebase/messaging') as typeof import('@react-native-firebase/messaging');
    const messaging = m.getMessaging();
    await m.requestPermission(messaging);
    const token = await m.getToken(messaging);
    if (!token) return 'unavailable';
    await api.post('/me/device-tokens', { token, platform: Platform.OS });
    return 'registered';
  } catch {
    return 'unavailable';
  }
}
