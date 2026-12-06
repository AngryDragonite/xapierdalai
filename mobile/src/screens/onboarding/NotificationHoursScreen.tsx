import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PROVISIONAL_DEFAULTS } from '../../shared';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { registerForPush } from '../../state/push';
import { AppText, SwitchRow } from '../../components/ui';
import { TimeWindowPicker } from '../../components/pickers';
import { ErrorState } from '../../components/states';
import { spacing } from '../../theme';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'NotificationHours'>;

/** Step 7 – notification window (spec §9). Also asks for push permission + registers FCM token. */
export default function NotificationHoursScreen({ navigation }: Props) {
  const { me, updateSettings } = useSession();
  const s = me?.settings;
  const [enabled, setEnabled] = useState(s?.notificationsEnabled ?? true);
  const [start, setStart] = useState(s?.notificationWindowStart ?? PROVISIONAL_DEFAULTS.notificationWindow.startMinute);
  const [end, setEnd] = useState(s?.notificationWindowEnd ?? PROVISIONAL_DEFAULTS.notificationWindow.endMinute);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const next = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ notificationsEnabled: enabled, notificationWindowStart: start, notificationWindowEnd: end });
      if (enabled) await registerForPush(); // never throws; Firebase config is still TODO
      navigation.navigate('UsageAccess');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={7}
      title="Kiedy możemy Ci dokuczać?"
      subtitle={`Do ${s?.dailyNotificationBudget ?? PROVISIONAL_DEFAULTS.dailyNotificationBudget} powiadomień dziennie, w losowych momentach tego okna. Liczbę i godziny ciszy zmienisz w ustawieniach.`}
      onNext={next}
      nextLoading={saving}
      error={error ? <ErrorState error={error} onRetry={next} /> : null}>
      <SwitchRow label="Powiadomienia" value={enabled} onValueChange={setEnabled} />
      {enabled ? (
        <TimeWindowPicker
          start={start}
          end={end}
          onChange={(a, b) => {
            setStart(a);
            setEnd(b);
          }}
        />
      ) : (
        <AppText dim style={{ marginTop: spacing.sm }}>
          Bez powiadomień. Odważnie. Zobaczymy, jak długo wytrzymasz bez nas.
        </AppText>
      )}
    </OnboardingLayout>
  );
}
