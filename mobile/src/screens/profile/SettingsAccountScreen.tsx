import React, { useState } from 'react';
import { describeError } from '../../api/client';
import { useSession } from '../../state/session';
import { AppText, Button, Card, Screen, SectionTitle } from '../../components/ui';
import { colors, spacing } from '../../theme';
import { appAlert } from '../../components/Dialog';

export default function SettingsAccountScreen() {
  const { me, signOut, deleteAccount } = useSession();
  const [busy, setBusy] = useState<'logout' | 'delete' | null>(null);

  const logout = async () => {
    setBusy('logout');
    await signOut();
  };

  const doDelete = async () => {
    setBusy('delete');
    try {
      await deleteAccount();
    } catch (e) {
      setBusy(null);
      appAlert('Nie udało się usunąć konta', describeError(e));
    }
  };

  const confirmDelete = () =>
    appAlert('Usunąć konto?', 'Usuniemy konto i wszystkie Twoje dane: cele, postępy, XP, screen time, członkostwa w grupach.', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Dalej',
        style: 'destructive',
        onPress: () =>
          appAlert('Na pewno?', 'Tego nie da się cofnąć. Nawet babcia tego nie odkręci.', [
            { text: 'Zostaję', style: 'cancel' },
            { text: 'Usuń na zawsze', style: 'destructive', onPress: doDelete },
          ]),
      },
    ]);

  return (
    <Screen edges={[]}>
      <Card>
        <AppText variant="bodyBold">{me?.profile.username}</AppText>
        <AppText variant="caption" dim>{`Konto od ${me ? new Date(me.profile.createdAt).toLocaleDateString('pl-PL') : '–'}`}</AppText>
      </Card>
      <Button title="Wyloguj" variant="secondary" loading={busy === 'logout'} onPress={logout} />
      <SectionTitle>Strefa zagrożenia</SectionTitle>
      {/* TODO(spec §21): data export format (/me/export) and retention undecided – not exposed yet. */}
      <AppText variant="caption" dim style={{ marginBottom: spacing.sm }}>
        Usunięcie konta kasuje wszystkie dane. Z raportów grupowych znikną Twoje sekcje zgodnie z zasadami retencji (w trakcie ustalania).
      </AppText>
      <Button title="Usuń konto i dane" variant="danger" loading={busy === 'delete'} onPress={confirmDelete} />
      <AppText variant="caption" style={{ color: colors.textFaint, marginTop: spacing.lg }}>
        Regulamin i polityka prywatności – wkrótce.
      </AppText>
    </Screen>
  );
}
