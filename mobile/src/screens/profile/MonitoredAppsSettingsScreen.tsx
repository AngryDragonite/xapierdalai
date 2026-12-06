import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Screen } from '../../components/ui';
import { useRewards } from '../../components/rewards/RewardsProvider';
import { MonitoredAppsEditor } from '../onboarding/MonitoredAppsEditor';

export default function MonitoredAppsSettingsScreen() {
  const navigation = useNavigation();
  const { toast } = useRewards();
  return (
    <Screen edges={[]}>
      <MonitoredAppsEditor
        onSaved={apps => {
          toast(`Zapisano. Monitorowane aplikacje: ${apps.length}.`, 'success');
          navigation.goBack();
        }}
      />
    </Screen>
  );
}
