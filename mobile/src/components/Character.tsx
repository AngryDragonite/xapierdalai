import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import type { CharacterMood, Personality } from '../shared';
import { colors, personalityColors } from '../theme';
import { CHARACTER_ICON, Icon, MOOD_ICON } from './Icon';
import { PERSONALITY_INFO } from '../copy';

const MOOD_LABEL: Record<CharacterMood, string> = {
  DISAPPOINTED: 'zawiedziona mina',
  NEUTRAL: 'neutralna mina',
  GRUDGING_RESPECT: 'niechętny szacunek',
  FURIOUS: 'wściekłość',
};

/** TODO(spec §7/§20): placeholder character – line icon + mood badge until final art & animations exist. */
export function CharacterAvatar({ personality, mood = 'NEUTRAL', size = 72 }: { personality: Personality; mood?: CharacterMood; size?: number }) {
  return (
    <View
      accessible
      accessibilityLabel={`${PERSONALITY_INFO[personality].name}, ${MOOD_LABEL[mood]}`}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: colors.surfaceAlt,
        borderWidth: 3,
        borderColor: personalityColors[personality],
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <Icon name={CHARACTER_ICON[personality]} size={size * 0.62} color={personalityColors[personality]} strokeWidth={1.7} />
      <View
        style={{
          position: 'absolute',
          right: -4,
          bottom: -4,
          backgroundColor: colors.surface,
          borderRadius: size / 4,
          padding: 2,
          borderWidth: 1,
          borderColor: colors.border,
        }}>
        <Icon name={MOOD_ICON[mood]} size={size * 0.28} color={colors.text} />
      </View>
    </View>
  );
}

export function UserAvatar({ avatar, size = 48 }: { avatar: string | null | undefined; size?: number }) {
  return (
    <View
      accessibilityLabel="Awatar"
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.55 }}>{avatar || '🙂'}</Text>
    </View>
  );
}
