import React from 'react';
import { Pressable, View } from 'react-native';
import { PERSONALITIES, ROAST_LEVELS, type Personality, type RoastLevel } from '../shared';
import { PERSONALITY_INFO, ROAST_LEVEL_INFO } from '../copy';
import { colors, personalityColors, radii, spacing } from '../theme';
import { CharacterAvatar } from './Character';
import { AppText, Button, Stepper, minutesToHHMM } from './ui';
import { Icon } from './Icon';

export function PersonalityPicker({ value, onChange }: { value: Personality; onChange: (p: Personality) => void }) {
  return (
    <View>
      {PERSONALITIES.map(p => {
        const info = PERSONALITY_INFO[p];
        const selected = p === value;
        return (
          <Pressable
            key={p}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={`${info.name}. ${info.tagline}`}
            onPress={() => onChange(p)}
            style={{
              flexDirection: 'row',
              gap: spacing.md,
              padding: spacing.lg,
              borderRadius: radii.lg,
              borderWidth: 2,
              borderColor: selected ? personalityColors[p] : colors.border,
              backgroundColor: colors.surface,
              marginBottom: spacing.md,
            }}>
            <CharacterAvatar personality={p} mood={selected ? 'GRUDGING_RESPECT' : 'NEUTRAL'} size={60} />
            <View style={{ flex: 1 }}>
              <AppText variant="h2">{info.name}</AppText>
              <AppText variant="caption" dim>
                {info.tagline}
              </AppText>
              <AppText style={{ marginTop: spacing.sm, fontStyle: 'italic' }}>„{info.sample}”</AppText>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** maxLevel: levels above it are shown locked (minors: MINOR_MAX_ROAST_LEVEL). */
export function RoastLevelPicker({ value, onChange, maxLevel = 5 }: { value: RoastLevel; onChange: (l: RoastLevel) => void; maxLevel?: RoastLevel }) {
  return (
    <View accessibilityRole="radiogroup">
      {ROAST_LEVELS.map(l => {
        const info = ROAST_LEVEL_INFO[l];
        const selected = l === value;
        const locked = l > maxLevel;
        return (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: locked }}
            accessibilityLabel={`Poziom ${l}: ${info.name}. ${locked ? 'Dostępny od 18 lat.' : info.description}`}
            onPress={() => !locked && onChange(l)}
            disabled={locked}
            style={{
              opacity: locked ? 0.4 : 1,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.md,
              padding: spacing.md,
              borderRadius: radii.md,
              borderWidth: 2,
              borderColor: selected ? colors.primary : colors.border,
              backgroundColor: selected ? colors.surfaceAlt : colors.surface,
              marginBottom: spacing.sm,
            }}>
            <AppText variant="h1" style={{ width: 32, textAlign: 'center', color: l >= 4 ? colors.primary : colors.text }}>
              {l}
            </AppText>
            <View style={{ flex: 1 }}>
              <AppText variant="bodyBold">{info.name}</AppText>
              <AppText variant="caption" dim>
                {locked ? 'Dostępny od 18 lat.' : info.description}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {Array.from({ length: l }, (_, i) => (
                <Icon key={i} name="flame" size={16} color={l >= 4 ? colors.primary : colors.accent} />
              ))}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const STEP = 30;
const clampDay = (m: number) => ((m % 1440) + 1440) % 1440;

export function TimeWindowPicker({
  start,
  end,
  onChange,
  labels = ['Od', 'Do'],
}: {
  start: number;
  end: number;
  onChange: (start: number, end: number) => void;
  labels?: [string, string];
}) {
  return (
    <View>
      <Stepper label={labels[0]} value={start} min={0} max={1440 - STEP} step={STEP} format={minutesToHHMM} onChange={v => onChange(clampDay(v), end)} />
      <Stepper label={labels[1]} value={end} min={0} max={1440 - STEP} step={STEP} format={minutesToHHMM} onChange={v => onChange(start, clampDay(v))} />
    </View>
  );
}

export function QuietHoursEditor({
  value,
  onChange,
}: {
  value: { startMinute: number; endMinute: number }[];
  onChange: (v: { startMinute: number; endMinute: number }[]) => void;
}) {
  return (
    <View>
      {value.length === 0 ? (
        <AppText dim variant="caption">
          Brak godzin ciszy.
        </AppText>
      ) : null}
      {value.map((q, i) => (
        <View key={i} style={{ borderBottomWidth: 1, borderColor: colors.border, paddingBottom: spacing.sm, marginBottom: spacing.sm }}>
          <TimeWindowPicker
            start={q.startMinute}
            end={q.endMinute}
            labels={[`Cisza ${i + 1} od`, `Cisza ${i + 1} do`]}
            onChange={(s, e) => onChange(value.map((x, j) => (j === i ? { startMinute: s, endMinute: e } : x)))}
          />
          <Button title="Usuń" variant="ghost" small onPress={() => onChange(value.filter((_, j) => j !== i))} style={{ alignSelf: 'flex-start' }} />
        </View>
      ))}
      <Button title="+ Dodaj godziny ciszy" variant="secondary" small onPress={() => onChange([...value, { startMinute: 22 * 60, endMinute: 7 * 60 }])} />
    </View>
  );
}

export function EmojiPicker({ options, value, onChange }: { options: string[]; value: string | null; onChange: (e: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      {options.map(e => (
        <Pressable
          key={e}
          accessibilityRole="radio"
          accessibilityState={{ selected: e === value }}
          accessibilityLabel={`Awatar ${e}`}
          onPress={() => onChange(e)}
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceAlt,
            borderWidth: 2,
            borderColor: e === value ? colors.primary : 'transparent',
          }}>
          <AppText style={{ fontSize: 28 }}>{e}</AppText>
        </Pressable>
      ))}
    </View>
  );
}
