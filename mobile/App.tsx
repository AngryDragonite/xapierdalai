/**
 * XapierdalAI – app root (owner: mobile-core).
 */
import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SessionProvider } from './src/state/session';
import { RewardsProvider } from './src/components/rewards/RewardsProvider';
import { CompletionGateProvider } from './src/components/antiCheat/CompletionGate';
import { RootNavigator } from './src/navigation/RootNavigator';
import { DialogHost } from './src/components/Dialog';

function App() {
  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <SessionProvider>
        <RewardsProvider>
          <CompletionGateProvider>
            <RootNavigator />
            <DialogHost />
          </CompletionGateProvider>
        </RewardsProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}

export default App;
