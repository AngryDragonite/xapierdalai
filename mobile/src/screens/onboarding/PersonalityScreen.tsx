import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PROVISIONAL_DEFAULTS, type Personality } from '../../shared';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { PersonalityPicker } from '../../components/pickers';
import { ErrorState } from '../../components/states';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'Personality'>;

/** Step 4 – AI personality. TODO(spec §4): default personality undecided – shared PROVISIONAL_DEFAULTS used. */
export default function PersonalityScreen({ navigation }: Props) {
  const { me, updateSettings } = useSession();
  const [value, setValue] = useState<Personality>(me?.settings.personality ?? PROVISIONAL_DEFAULTS.personality);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const next = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ personality: value });
      navigation.navigate('RoastLevel');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={4}
      title="Kto będzie Cię pilnował?"
      subtitle="Możesz zmienić w każdej chwili w ustawieniach."
      onNext={next}
      nextLoading={saving}
      error={error ? <ErrorState error={error} onRetry={next} /> : null}>
      <PersonalityPicker value={value} onChange={setValue} />
    </OnboardingLayout>
  );
}
