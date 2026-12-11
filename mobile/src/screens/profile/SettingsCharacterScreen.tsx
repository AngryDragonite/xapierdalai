import React from 'react';
import { useSession } from '../../state/session';
import { MINOR_MAX_ROAST_LEVEL } from '../../shared';
import { setCensorship, useCensorship, useCensorshipForced } from '../../state/censorship';
import { AppText, Screen, SectionTitle, SwitchRow } from '../../components/ui';
import { PersonalityPicker, RoastLevelPicker } from '../../components/pickers';
import { LoadingState } from '../../components/states';
import { spacing } from '../../theme';
import { useSettingsPatch } from './useSettingsPatch';

export default function SettingsCharacterScreen() {
  const { me } = useSession();
  const { patch } = useSettingsPatch();
  const censorship = useCensorship();
  const censorshipForced = useCensorshipForced();
  if (!me) return <Screen><LoadingState /></Screen>;
  return (
    <Screen edges={[]}>
      <SectionTitle>Osobowość AI</SectionTitle>
      <PersonalityPicker value={me.settings.personality} onChange={p => patch({ personality: p })} />
      <SectionTitle>Poziom roastu (maksymalny)</SectionTitle>
      <RoastLevelPicker value={me.settings.roastLevel} onChange={l => patch({ roastLevel: l })} maxLevel={me.profile.isMinor ? MINOR_MAX_ROAST_LEVEL : 5} />
      {/* TODO(spec §8): roast modes DYNAMIC/RANDOM/CHAOS need business rules – only FIXED is offered. */}
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        Tryb: stały. Inne tryby (dynamiczny, losowy, chaos) – jeszcze nieustalone. Intensywność nigdy nie przekroczy wybranego poziomu.
      </AppText>
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        Legendarną pochwałę zdobywa się raz na konto – zmiana postaci nie pozwala zdobyć jej ponownie.
      </AppText>
      <SectionTitle>Cenzura</SectionTitle>
      <SwitchRow
        label="Tryb z cenzurą"
        description={
          censorshipForced
            ? 'Do 18. roku życia przekleństwa są zawsze wygwiazdkowane (k*rwa zamiast pełnej wersji). Roast zostaje tak samo ostry.'
            : 'Roast zostaje tak samo ostry, tylko przekleństwa dostają gwiazdkę: k*rwa zamiast pełnej wersji. Działa na tym telefonie.'
        }
        value={censorship}
        onValueChange={setCensorship}
        disabled={censorshipForced}
      />
    </Screen>
  );
}
