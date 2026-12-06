import React, { useEffect, useState } from 'react';
import type { ScreenTimeVisibility } from '../../shared';
import { useSession } from '../../state/session';
import { isUsageAccessGranted, openUsageAccessSettings, syncScreenTimeNow } from '../../state/screenTime';
import { PROVISIONAL_DEFAULT_GOAL_VISIBILITY } from '../../state/provisional';
import { AppText, Button, Card, Screen, SectionTitle, Segmented, SwitchRow } from '../../components/ui';
import { LoadingState } from '../../components/states';
import { colors, spacing } from '../../theme';
import { VISIBILITY_INFO } from '../goals/goalMeta';
import { useSettingsPatch } from './useSettingsPatch';
import { appAlert } from '../../components/Dialog';

const ST_VIS: { value: ScreenTimeVisibility; label: string }[] = [
  { value: 'PRIVATE', label: 'Prywatny' },
  { value: 'TOTALS_ONLY', label: 'Tylko suma' },
  { value: 'PER_APP', label: 'Per aplikacja' },
];

export default function SettingsPrivacyScreen() {
  const { me } = useSession();
  const { patch } = useSettingsPatch();
  const [granted, setGranted] = useState<boolean | null>(null);
  useEffect(() => {
    isUsageAccessGranted().then(setGranted);
  }, []);
  if (!me) return <Screen><LoadingState /></Screen>;
  const s = me.settings;

  const setTracking = (v: boolean) => {
    if (v) {
      patch({ trackingConsent: true }).then(ok => {
        if (ok && !granted) openUsageAccessSettings();
        if (ok && granted) syncScreenTimeNow();
      });
      return;
    }
    appAlert(
      'Wycofać zgodę na tracking?',
      'Przestaniemy zbierać i wysyłać dane o korzystaniu z aplikacji. Cele ograniczające nie będą się liczyć automatycznie, a w rankingach screen time zobaczysz „niekompletne dane” (nie wygraną). Uprawnienie systemowe możesz dodatkowo odebrać w ustawieniach Androida.',
      [
        { text: 'Anuluj', style: 'cancel' },
        { text: 'Wycofaj', style: 'destructive', onPress: () => patch({ trackingConsent: false }) },
      ],
    );
  };

  return (
    <Screen edges={[]}>
      <SectionTitle>Tracking screen time</SectionTitle>
      <SwitchRow label="Zgoda na zbieranie statystyk" description="Tylko czas i uruchomienia wybranych aplikacji. Bez treści." value={s.trackingConsent} onValueChange={setTracking} />
      {granted === false && s.trackingConsent ? (
        <Card style={{ borderColor: colors.warning }}>
          <AppText variant="caption">Brak uprawnienia systemowego „Dostęp do danych o użyciu”.</AppText>
          <Button title="Otwórz ustawienia Androida" variant="secondary" small onPress={() => openUsageAccessSettings()} />
        </Card>
      ) : null}

      <SectionTitle>Prywatność</SectionTitle>
      <AppText variant="bodyBold">Widoczność screen time dla znajomych</AppText>
      <Segmented options={ST_VIS} value={s.screenTimeVisibility} onChange={v => patch({ screenTimeVisibility: v })} />
      <AppText variant="caption" dim>
        {`Widoczność celów ustawiasz osobno przy każdym celu. Nowe cele domyślnie: „${VISIBILITY_INFO[PROVISIONAL_DEFAULT_GOAL_VISIBILITY].label}”. Prywatne cele liczą się do Twoich statystyk, ale szczegóły nie trafiają do znajomych ani raportów grupowych.`}
      </AppText>

      <SectionTitle>Społeczność i zabawy</SectionTitle>
      <SwitchRow label="Udział w roastach grupowych" description="Twoje dane w cotygodniowym raporcie grupy (z Twoim limitem intensywności)." value={s.groupRoastOptIn} onValueChange={v => patch({ groupRoastOptIn: v })} />
      <SwitchRow label="Zaczepki od znajomych" value={s.tauntsEnabled} onValueChange={v => patch({ tauntsEnabled: v })} />
      <SwitchRow
        label="Fake anti-cheat"
        description="Czasem utrudnimy Ci zaliczenie dla żartu. Zawsze da się pominąć i nigdy nie blokuje postępu."
        value={s.fakeAntiCheatEnabled}
        onValueChange={v => patch({ fakeAntiCheatEnabled: v })}
      />
      <AppText variant="caption" dim style={{ marginTop: spacing.md }}>
        Blokowanie osób i wyciszanie grup znajdziesz w zakładce Ekipa.
      </AppText>
    </Screen>
  );
}
