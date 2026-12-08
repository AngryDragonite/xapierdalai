import { PermissionsAndroid, Platform } from 'react-native';
import { api } from '../api/client';

type MessagingModule = typeof import('@react-native-firebase/messaging');

// required lazily so a missing native Firebase setup cannot crash app start
function loadMessaging(): MessagingModule | null {
  try {
    return require('@react-native-firebase/messaging') as MessagingModule;
  } catch {
    return null;
  }
}

async function uploadToken(token: string): Promise<void> {
  await api.post('/me/device-tokens', { token, platform: Platform.OS });
}

/**
 * Requests notification permission and registers the FCM token (POST /me/device-tokens).
 * Called on every start of a signed-in session (RootNavigator) and from notification settings.
 * Never throws.
 */
export async function registerForPush(): Promise<'registered' | 'denied' | 'unavailable'> {
  try {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS);
      if (r !== PermissionsAndroid.RESULTS.GRANTED) return 'denied';
    }
    const m = loadMessaging();
    if (!m) return 'unavailable';
    const messaging = m.getMessaging();
    await m.requestPermission(messaging);
    const token = await m.getToken(messaging);
    if (!token) return 'unavailable';
    await uploadToken(token);
    return 'registered';
  } catch (e) {
    console.warn('[push] registration failed', e);
    return 'unavailable';
  }
}

/** Re-uploads the token whenever FCM rotates it. Returns an unsubscribe function. */
export function listenForTokenRefresh(): () => void {
  try {
    const m = loadMessaging();
    if (!m) return () => undefined;
    return m.onTokenRefresh(m.getMessaging(), (token) => {
      uploadToken(token).catch((e) => console.warn('[push] token refresh upload failed', e));
    });
  } catch {
    return () => undefined;
  }
}
