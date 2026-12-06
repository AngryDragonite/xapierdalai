/**
 * Smoke test: providers boot and resolve the session (signed out) with native modules mocked.
 * The real navigator is mocked because jest.config.js (not owned by mobile-core) does not transform
 * @react-navigation ESM – see docs/requests/mobile-core.md.
 */
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => store.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => void store.set(k, v)),
      removeItem: jest.fn(async (k: string) => void store.delete(k)),
    },
  };
});
jest.mock('@react-native-firebase/messaging', () => ({}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }));
jest.mock('react-native-share', () => ({ __esModule: true, default: { open: jest.fn() } }));
jest.mock('../src/native/screenTime', () => ({
  isUsageAccessGranted: async () => false,
  openUsageAccessSettings: async () => {},
  listLaunchableApps: async () => [],
  syncScreenTimeNow: async () => {},
  startScreenTimeAutoSync: () => () => {},
}));
jest.mock('../src/features/push', () => ({ registerPushTapRouting: () => () => {} }));

jest.mock('../src/navigation/RootNavigator', () => {
  const { Text } = require('react-native');
  const { useSession } = require('../src/state/session');
  return {
    RootNavigator: () => {
      const { status } = useSession();
      return <Text>{`XapierdalAI status=${status}`}</Text>;
    },
  };
});

import App from '../App';

test('boots to signed-out state without stored tokens', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;
  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(r => setTimeout(() => r(), 0));
  });
  const json = JSON.stringify(tree!.toJSON());
  expect(json).toContain('status=signedOut');
  await ReactTestRenderer.act(async () => tree!.unmount());
});
