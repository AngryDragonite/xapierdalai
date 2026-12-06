/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

// FCM background messages (data-only). Guarded: Firebase config (google-services.json) is still TODO.
try {
  const messaging = require('@react-native-firebase/messaging');
  messaging.setBackgroundMessageHandler(messaging.getMessaging(), async () => {
    // Notifications are displayed by the OS; tap routing is registered in RootNavigator (features/push).
  });
} catch (e) {
  // Firebase not configured – push disabled.
}

AppRegistry.registerComponent(appName, () => App);
