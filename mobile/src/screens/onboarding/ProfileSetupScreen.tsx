import React, { useState } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { PROVISIONAL_USER_AVATARS } from '../../state/provisional';
import { Field, SectionTitle } from '../../components/ui';
import { EmojiPicker } from '../../components/pickers';
import { ErrorState } from '../../components/states';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'ProfileSetup'>;

/** Step 3 – username + avatar. */
export default function ProfileSetupScreen({ navigation }: Props) {
  const { me, updateProfile } = useSession();
  const [username, setUsername] = useState(me?.profile.username ?? '');
  const [avatar, setAvatar] = useState<string | null>(me?.profile.avatar ?? PROVISIONAL_USER_AVATARS[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const next = async () => {
    setSaving(true);
    setError(null);
    try {
      await updateProfile({ username: username.trim(), avatar });
      navigation.navigate('Personality');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={3}
      title="Kim jesteś?"
      subtitle="Nazwa i awatar. Znajomi będą to widzieć w rankingach. Wybieraj mądrze. Albo nie."
      onNext={next}
      nextDisabled={!username.trim()}
      nextLoading={saving}
      error={error ? <ErrorState error={error} onRetry={next} /> : null}>
      <Field label="Nazwa użytkownika" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={30} />
      <SectionTitle>Awatar</SectionTitle>
      <EmojiPicker options={PROVISIONAL_USER_AVATARS} value={avatar} onChange={setAvatar} />
    </OnboardingLayout>
  );
}
