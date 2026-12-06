import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { AuthStackParamList } from '../../navigation/types';
import { AppText, Button, Screen } from '../../components/ui';
import { CHARACTER_EMOJI, colors, spacing } from '../../theme';
import { ONBOARDING_TOTAL_STEPS } from './OnboardingLayout';

type Props = NativeStackScreenProps<AuthStackParamList, 'Intro'>;

/** Step 1 – humorous intro (spec §4). */
export default function IntroScreen({ navigation }: Props) {
  return (
    <Screen edges={['top', 'bottom']} contentStyle={{ flexGrow: 1, justifyContent: 'center' }}>
      <AppText variant="caption" dim>{`1/${ONBOARDING_TOTAL_STEPS}`}</AppText>
      <AppText style={{ fontSize: 56, marginVertical: spacing.lg }}>
        {CHARACTER_EMOJI.GRANDMA} {CHARACTER_EMOJI.TRAINER} {CHARACTER_EMOJI.GENERAL}
      </AppText>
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
