import React, { useState } from 'react';
import { useSession } from '../../state/session';
import { registerForPush } from '../../state/push';
import { PROVISIONAL_NOTIFICATION_BUDGET_RANGE } from '../../state/provisional';
import { AppText, Button, Screen, SectionTitle, Stepper, SwitchRow } from '../../components/ui';
import { QuietHoursEditor, TimeWindowPicker } from '../../components/pickers';
import { LoadingState } from '../../components/states';
import { spacing } from '../../theme';
import { useSettingsPatch } from './useSettingsPatch';

export default function SettingsNotificationsScreen() {
  const { me } = useSession();
  const { patch, saving } = useSettingsPatch();
  const s = me?.settings;
  const [enabled, setEnabled] = useState(s?.notificationsEnabled ?? true);
  const [budget, setBudget] = useState(s?.dailyNotificationBudget ?? 5);
  const [start, setStart] = useState(s?.notificationWindowStart ?? 540);
  const [end, setEnd] = useState(s?.notificationWindowEnd ?? 1260);
  const [quiet, setQuiet] = useState(s?.quietHours ?? []);
  const [pushStatus, setPushStatus] = useState<string | null>(null);
  if (!s) return <Screen><LoadingState /></Screen>;

  const save = async () => {
    const ok = await patch({ notificationsEnabled: enabled, dailyNotificationBudget: budget, notificationWindowStart: start, notificationWindowEnd: end, quietHours: quiet });
    if (ok && enabled) {
      const r = await registerForPush();
      setPushStatus(r === 'registered' ? 'Powiadomienia push aktywne.' : r === 'denied' ? 'Brak zgody systemu na powiadomienia – włącz je w ustawieniach Androida.' : 'Nie udało się włączyć powiadomień push – spróbuj ponownie później.');
    }
  };

  return (
    <Screen edges={[]}>
      <SwitchRow label="Powiadomienia" description="Wyłączenie = zero roastów w powiadomieniach." value={enabled} onValueChange={setEnabled} />
      {enabled && (
        <>
          <SectionTitle>Budżet dzienny</SectionTitle>
          <Stepper label="Maks. powiadomień / dzień" value={budget} min={PROVISIONAL_NOTIFICATION_BUDGET_RANGE.min} max={PROVISIONAL_NOTIFICATION_BUDGET_RANGE.max} onChange={setBudget} />
          <AppText variant="caption" dim>
            Zdarzenia (np. przekroczony limit) też zużywają budżet.
          </AppText>
          <SectionTitle>Okno powiadomień</SectionTitle>
          <TimeWindowPicker start={start} end={end} onChange={(a, b) => { setStart(a); setEnd(b); }} />
          <SectionTitle>Godziny ciszy</SectionTitle>
          <QuietHoursEditor value={quiet} onChange={setQuiet} />
        </>
      )}
      <Button title="Zapisz" onPress={save} loading={saving !== null} style={{ marginTop: spacing.lg }} />
      {pushStatus ? <AppText variant="caption" dim>{pushStatus}</AppText> : null}
    </Screen>
  );
}
