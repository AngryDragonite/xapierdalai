import React from 'react';
import { View } from 'react-native';
import { Text } from './Text';
import type { CharacterMood, Personality } from '../shared';
import { CHARACTER_EMOJI, MOOD_EMOJI, colors, personalityColors } from '../theme';
import { PERSONALITY_INFO } from '../copy';

const MOOD_LABEL: Record<CharacterMood, string> = {
  DISAPPOINTED: 'zawiedziona mina',
  NEUTRAL: 'neutralna mina',
  GRUDGING_RESPECT: 'niechętny szacunek',
  FURIOUS: 'wściekłość',
};

/** TODO(spec §7/§20): placeholder character – emoji + mood badge until final art & animations exist. */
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
      <Text style={{ fontSize: size * 0.5 }}>{CHARACTER_EMOJI[personality]}</Text>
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
        <Text style={{ fontSize: size * 0.26 }}>{MOOD_EMOJI[mood]}</Text>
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
