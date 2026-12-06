import React from 'react';
import { View } from 'react-native';
import { AppText, Button, ProgressBar, Screen } from '../../components/ui';
import { colors, spacing } from '../../theme';

export const ONBOARDING_TOTAL_STEPS = 11;

export function OnboardingLayout({
  step,
  title,
  subtitle,
  children,
  onNext,
  nextLabel = 'Dalej',
  nextDisabled,
  nextLoading,
  onSkip,
  skipLabel = 'Pomiń',
  error,
}: {
  step: number;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  onNext?: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  nextLoading?: boolean;
  onSkip?: () => void;
  skipLabel?: string;
  error?: React.ReactNode;
}) {
  return (
    <Screen edges={['top', 'bottom']}>
      <View accessible accessibilityLabel={`Krok ${step} z ${ONBOARDING_TOTAL_STEPS}`} style={{ marginBottom: spacing.lg }}>
        <ProgressBar value={step / ONBOARDING_TOTAL_STEPS} height={6} color={colors.accent} />
        <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>{`${step}/${ONBOARDING_TOTAL_STEPS}`}</AppText>
      </View>
      <AppText variant="h1" accessibilityRole="header">
        {title}
      </AppText>
      {subtitle ? (
        <AppText dim style={{ marginTop: spacing.xs, marginBottom: spacing.md }}>
          {subtitle}
        </AppText>
      ) : (
        <View style={{ height: spacing.md }} />
      )}
      {children}
      {error}
      {onNext ? <Button title={nextLabel} onPress={onNext} disabled={nextDisabled} loading={nextLoading} style={{ marginTop: spacing.lg }} /> : null}
      {onSkip ? <Button title={skipLabel} variant="ghost" onPress={onSkip} /> : null}
    </Screen>
  );
}
