import React, { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { describeError, ApiError } from '../api/client';
import { useCopy } from '../copy/useCopy';
import { colors, spacing } from '../theme';
import { UI } from '../copy';
import { AppText, Button, Card } from './ui';

/** Loading with a personality line. */
export function LoadingState() {
  const { t } = useCopy();
  const [line] = useState(() => t('loading'));
  return (
    <View style={{ padding: spacing.xl, alignItems: 'center' }} accessibilityLiveRegion="polite">
      <ActivityIndicator color={colors.primary} size="large" />
      <AppText dim style={{ marginTop: spacing.md, textAlign: 'center' }}>
        {line}
      </AppText>
    </View>
  );
}

/** Error = joke + ALWAYS a clear, readable message (no codes – TODO 6) + retry (spec §20). */
export function ErrorState({ error, onRetry, compact }: { error: unknown; onRetry?: () => void; compact?: boolean }) {
  const { t } = useCopy();
  const isNet = error instanceof ApiError && error.isNetwork;
  const [joke] = useState(() => t(isNet ? 'networkError' : 'genericError'));
  return (
    <Card style={{ borderColor: colors.danger }} >
      <View accessibilityRole="alert">
        {!compact && <AppText variant="bodyBold">{joke}</AppText>}
        <AppText variant="caption" dim style={{ marginTop: spacing.xs }} selectable>
          {describeError(error)}
        </AppText>
      </View>
      {onRetry ? <Button title={UI.retry} variant="secondary" small onPress={onRetry} style={{ marginTop: spacing.sm, alignSelf: 'flex-start' }} /> : null}
    </Card>
  );
}

export function EmptyState({ kind = 'emptyGeneric', action }: { kind?: 'emptyGoals' | 'emptyGeneric'; action?: React.ReactNode }) {
  const { t } = useCopy();
  const [line] = useState(() => t(kind));
  return (
    <View style={{ padding: spacing.xl, alignItems: 'center' }}>
      <AppText variant="h2" style={{ textAlign: 'center' }}>
        {line}
      </AppText>
      {action ? <View style={{ marginTop: spacing.md, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

/** Banner shown while offline / with queued ops. */
export function OfflineBanner({ offline, pending }: { offline: boolean; pending: number }) {
  if (!offline && pending === 0) return null;
  return (
    <View style={{ backgroundColor: colors.warning, padding: spacing.sm, borderRadius: 10, marginBottom: spacing.md }} accessibilityRole="alert">
      <AppText variant="caption" style={{ color: colors.primaryText, fontWeight: '700' }}>
        {offline ? 'Tryb offline – pokazuję ostatnie zapisane dane. ' : ''}
        {pending > 0 ? `Operacje czekające na wysłanie: ${pending}.` : ''}
      </AppText>
    </View>
  );
}
