import React, { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useSession } from '../../state/session';
import { isUsageAccessGranted, openUsageAccessSettings, syncScreenTimeNow } from '../../state/screenTime';
import { AppText, Button, Card } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { colors, spacing } from '../../theme';
import { OnboardingLayout } from './OnboardingLayout';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'UsageAccess'>;

/** Step 8 – OPTIONAL usage access (spec §4, §10, §21). Granting = consent to tracking; skipping is fine. */
export default function UsageAccessScreen({ navigation }: Props) {
  const { updateSettings } = useSession();
  const [granted, setGranted] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const check = useCallback(async () => setGranted(await isUsageAccessGranted()), []);

  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') check();
    });
    return () => sub.remove();
  }, [check]);

  const finish = async (consent: boolean) => {
    setSaving(true);
    setError(null);
    try {
      await updateSettings({ trackingConsent: consent });
      if (consent) syncScreenTimeNow();
      navigation.navigate('MonitoredApps');
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <OnboardingLayout
      step={8}
      title="Statystyki telefonu (opcjonalnie)"
      subtitle="Bez tego też działamy. Z tym – roasty mają twarde dowody. Znaczy: liczby."
      onNext={granted ? () => finish(true) : undefined}
      nextLabel="Dalej"
      nextLoading={saving}
      onSkip={() => finish(false)}
      skipLabel={granted ? 'Jednak nie zgadzam się na śledzenie' : 'Pomiń – bez statystyk'}
      error={error ? <ErrorState error={error} onRetry={() => finish(granted)} /> : null}>
      <Card>
        <AppText variant="bodyBold">Co zbieramy</AppText>
        <AppText dim>• czas w wybranych przez Ciebie aplikacjach, liczbę uruchomień, godziny korzystania</AppText>
        <AppText variant="bodyBold" style={{ marginTop: spacing.sm }}>
          Czego NIE zbieramy
        </AppText>
        <AppText dim>• treści, wiadomości, tego co oglądasz czy piszesz</AppText>
        <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
          Android pokazuje dane z opóźnieniem i nie zawsze kompletnie – oznaczamy to uczciwie. Zgodę wycofasz w każdej chwili w ustawieniach.
        </AppText>
      </Card>
      {granted ? (
        <AppText variant="bodyBold" style={{ color: colors.success }}>
          ✓ Dostęp przyznany.
        </AppText>
      ) : (
        <Button
          title="Przyznaj dostęp w ustawieniach Androida"
          onPress={async () => setOpenFailed(!(await openUsageAccessSettings()))}
        />
      )}
      {openFailed ? (
        <AppText variant="caption" style={{ color: colors.danger }}>
          Nie udało się otworzyć ustawień systemu (moduł natywny niedostępny?). Możesz pominąć i włączyć to później.
        </AppText>
      ) : null}
    </OnboardingLayout>
  );
}
