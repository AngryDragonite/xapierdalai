import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PROVISIONAL_DEFAULTS, type AiMessageDto } from '../../shared';
import type { OnboardingStackParamList } from '../../navigation/types';
import { api } from '../../api/client';
import { useSession } from '../../state/session';
import { LOCAL_SAMPLE_ROASTS, PERSONALITY_INFO, ROAST_LEVEL_INFO, bandFor } from '../../copy';
import { CharacterAvatar } from '../../components/Character';
import { AppText, Button, Card } from '../../components/ui';
import { colors, spacing } from '../../theme';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'SampleRoast'>;

/** Step 6 – sample roast for the chosen config (GET /onboarding/sample-roast, local fallback). */
export default function SampleRoastScreen({ navigation }: Props) {
  const { me } = useSession();
  const personality = me?.settings.personality ?? PROVISIONAL_DEFAULTS.personality;
  const level = me?.settings.roastLevel ?? PROVISIONAL_DEFAULTS.roastLevel;
  const [text, setText] = useState<string | null>(null);
  const [fallbackNote, setFallbackNote] = useState<string | null>(null);

  const load = useCallback(async () => {
    setText(null);
    setFallbackNote(null);
    try {
      const msg = await api.get<AiMessageDto>(`/onboarding/sample-roast?personality=${personality}&level=${level}`);
      setText(msg.content);
    } catch (e) {
      setText(LOCAL_SAMPLE_ROASTS[personality][bandFor(level)]);
      console.log('[sample-roast] server unavailable', e);
      setFallbackNote('Przykład lokalny – serwer chwilowo nie odpowiada.');
    }
  }, [personality, level]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <OnboardingLayout
      step={6}
      title="Tak to będzie brzmiało"
      subtitle={`${PERSONALITY_INFO[personality].name} · poziom ${level}: ${ROAST_LEVEL_INFO[level].name}`}
      onNext={() => navigation.navigate('NotificationHours')}
      nextLabel="Wytrzymam"
      onSkip={() => navigation.navigate('RoastLevel')}
      skipLabel="Za ostro / za słabo – zmień poziom">
      <Card>
        <View style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'center' }}>
          <CharacterAvatar personality={personality} mood="DISAPPOINTED" size={64} />
          <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
            {text ? <AppText variant="bodyBold">{text}</AppText> : <ActivityIndicator color={colors.primary} />}
          </View>
        </View>
        {fallbackNote ? (
          <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
            {fallbackNote}
          </AppText>
        ) : null}
      </Card>
      <Button title="Inny przykład" variant="secondary" small onPress={load} style={{ alignSelf: 'flex-start' }} />
    </OnboardingLayout>
  );
}
