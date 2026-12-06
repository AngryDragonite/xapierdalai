import React, { useState } from 'react';
import { Alert } from 'react-native';
import type { ContentReportTarget, CreateContentReportDto } from '../shared';
import { api, describeError } from '../api/client';
import { Button } from './ui';

/** TODO(spec §21): report reasons list / moderation flow undecided – provisional reasons. */
const REASONS = ['Obraźliwe / przekracza granice', 'Wymyślone dane', 'Ujawnia prywatne informacje', 'Inne'];

/** "Zgłoś" – POST /moderation/reports (spec §21). */
export function ReportContentButton({ targetType, targetId }: { targetType: ContentReportTarget; targetId: string }) {
  const [sent, setSent] = useState(false);
  const send = async (reason: string) => {
    try {
      const dto: CreateContentReportDto = { targetType, targetId, reason };
      await api.post('/moderation/reports', dto);
      setSent(true);
      Alert.alert('Zgłoszone', 'Dzięki. Sprawdzimy to.');
    } catch (e) {
      Alert.alert('Nie udało się wysłać zgłoszenia', describeError(e));
    }
  };
  return (
    <Button
      title={sent ? 'Zgłoszono' : 'Zgłoś'}
      variant="ghost"
      small
      disabled={sent}
      accessibilityLabel="Zgłoś tę treść"
      onPress={() =>
        Alert.alert('Zgłoś treść', 'Co jest nie tak?', [
          ...REASONS.map(r => ({ text: r, onPress: () => send(r) })),
          { text: 'Anuluj', style: 'cancel' as const },
        ])
      }
    />
  );
}
