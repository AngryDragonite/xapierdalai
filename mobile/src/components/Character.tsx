import React from 'react';
import { Image, type ImageSourcePropType, View } from 'react-native';
import { Text } from './Text';
import type { CharacterMood, Personality } from '../shared';
import { colors, personalityColors } from '../theme';
import { PERSONALITY_INFO } from '../copy';

const MOOD_LABEL: Record<CharacterMood, string> = {
  DISAPPOINTED: 'zawiedziona mina',
  NEUTRAL: 'neutralna mina',
  GRUDGING_RESPECT: 'niechętny szacunek',
  FURIOUS: 'wściekłość',
};

const ART: Record<Personality, Record<CharacterMood, ImageSourcePropType>> = {
  GRANDMA: {
    DISAPPOINTED: require('../assets/characters/grandma_disappointed.png'),
    NEUTRAL: require('../assets/characters/grandma_neutral.png'),
    GRUDGING_RESPECT: require('../assets/characters/grandma_grudging_respect.png'),
    FURIOUS: require('../assets/characters/grandma_furious.png'),
  },
  TRAINER: {
    DISAPPOINTED: require('../assets/characters/trainer_disappointed.png'),
    NEUTRAL: require('../assets/characters/trainer_neutral.png'),
    GRUDGING_RESPECT: require('../assets/characters/trainer_grudging_respect.png'),
    FURIOUS: require('../assets/characters/trainer_furious.png'),
  },
  GENERAL: {
    DISAPPOINTED: require('../assets/characters/general_disappointed.png'),
    NEUTRAL: require('../assets/characters/general_neutral.png'),
    GRUDGING_RESPECT: require('../assets/characters/general_grudging_respect.png'),
    FURIOUS: require('../assets/characters/general_furious.png'),
  },
};

/** Character portrait in a circle, framed in the personality's accent colour. Source sheets: assets-src/characters. */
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
        overflow: 'hidden',
      }}>
      <Image source={ART[personality][mood]} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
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
