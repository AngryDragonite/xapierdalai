import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { AppText, Button, Screen } from '../../components/ui';
import { colors, personalityColors, spacing } from '../../theme';
import { CHARACTER_ICON, Icon } from '../../components/Icon';
import { ONBOARDING_TOTAL_STEPS } from './OnboardingLayout';

type Props = NativeStackScreenProps<AuthStackParamList, 'Intro'>;

/** Step 1 – humorous intro (spec §4). */
export default function IntroScreen({ navigation }: Props) {
  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <AppText variant="caption" dim>{`1/${ONBOARDING_TOTAL_STEPS}`}</AppText>
      <View style={{ flexDirection: 'row', gap: spacing.lg, marginVertical: spacing.lg }}>
        {(['GRANDMA', 'TRAINER', 'GENERAL'] as const).map(p => (
          <Icon key={p} name={CHARACTER_ICON[p]} size={64} color={personalityColors[p]} strokeWidth={1.6} />
        ))}
      </View>
      <AppText variant="display" style={{ color: colors.primary }}>
        XapierdalAI
      </AppText>
      <AppText variant="h2" style={{ marginTop: spacing.sm }}>
        Twoje wymówki. Nasz materiał komediowy.
      </AppText>
      <AppText dim style={{ marginTop: spacing.lg }}>
        Ustawiasz cele, a my pilnujemy, żebyś je robił. Złośliwie. Sarkastycznie. Czasem z przekleństwami – ale tylko jeśli
        sam na to pozwolisz.
      </AppText>
      <AppText dim style={{ marginTop: spacing.sm }}>
        Roastujemy nawyki i prokrastynację. Nigdy Ciebie jako człowieka.
      </AppText>
      <View style={{ marginTop: spacing.xxl }}>
        <Button title="Dawaj, roastuj mnie" onPress={() => navigation.navigate('Auth', { mode: 'register' })} />
        <Button title="Mam już konto" variant="ghost" onPress={() => navigation.navigate('Auth', { mode: 'login' })} />
      </View>
    </Screen>
  );
}
