import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { OnboardingStackParamList } from '../../navigation/types';
import { OnboardingLayout } from './OnboardingLayout';
import { MonitoredAppsEditor } from './MonitoredAppsEditor';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'MonitoredApps'>;

/** Step 9 – pick monitored apps (PUT /screen-time/apps). Skippable. */
export default function MonitoredAppsScreen({ navigation }: Props) {
  return (
    <OnboardingLayout
      step={9}
      title="Które aplikacje Cię zjadają?"
      subtitle="Wybierz, co mamy obserwować. Resztę zostawiamy w spokoju."
      onSkip={() => navigation.navigate('FirstGoal')}>
      <MonitoredAppsEditor saveLabel="Zapisz i dalej" onSaved={() => navigation.navigate('FirstGoal')} />
    </OnboardingLayout>
  );
}
