import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MINOR_MAX_ROAST_LEVEL, PROVISIONAL_DEFAULTS, type RoastLevel } from '../../shared';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { AppText } from '../../components/ui';
import { RoastLevelPicker } from '../../components/pickers';
import { ErrorState } from '../../components/states';
import { spacing } from '../../theme';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'RoastLevel'>;

/**
 * Step 5 – roast level (= the MAX intensity the user accepts).
 * Minors (16–17) can pick at most MINOR_MAX_ROAST_LEVEL. TODO(spec §4/§8): default level – PROVISIONAL_DEFAULTS.
 */
export default function RoastLevelScreen({ navigation }: Props) {
  const { me, updateSettings } = useSession();
  const maxLevel: RoastLevel = me?.profile.isMinor ? MINOR_MAX_ROAST_LEVEL : 5;
  const [value, setValue] = useState<RoastLevel>(Math.min(me?.settings.roastLevel ?? PROVISIONAL_DEFAULTS.roastLevel, maxLevel) as RoastLevel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const next = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ roastLevel: value });
      navigation.navigate('SampleRoast');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={5}
      title="Jak mocno?"
      subtitle="To Twój maksymalny poziom. Nic ostrzejszego nie dostaniesz – nigdzie, nigdy."
      onNext={next}
      nextLoading={saving}
      error={error ? <ErrorState error={error} onRetry={next} /> : null}>
      <RoastLevelPicker value={value} onChange={setValue} maxLevel={maxLevel} />
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        Roastujemy nawyki, nie człowieka: nigdy wygląd, zdrowie czy inne wrażliwe sprawy.
      </AppText>
    </OnboardingLayout>
  );
}
