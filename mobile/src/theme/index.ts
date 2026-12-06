import type { CharacterMood, Personality } from '../shared';

/**
 * TODO(spec §20): provisional palette & typography – final visual identity, colors, fonts,
 * character art and animations are undecided. Keep everything themable from here.
 */
export const colors = {
  bg: '#0E0E11',
  surface: '#18181D',
  surfaceAlt: '#232329',
  border: '#2F2F38',
  text: '#F4F2EC',
  textDim: '#9D9CA6',
  textFaint: '#6A6974',
  primary: '#FF4D2E',
  primaryText: '#111111',
  accent: '#FFD23F',
  success: '#3DDC84',
  warning: '#FF9F0A',
  danger: '#FF453A',
  overlay: 'rgba(0,0,0,0.72)',
  legendary: '#F5C542',
};

/** TODO(spec §7/§20): per-character accent colors are placeholders. */
export const personalityColors: Record<Personality, string> = {
  GRANDMA: '#C99BFF',
  TRAINER: '#FF4D2E',
  GENERAL: '#8DBF4B',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radii = { sm: 8, md: 14, lg: 22, pill: 999 };

/** TODO(spec §20): typography tokens – system font until a brand font is chosen. */
export const typography = {
  display: { fontSize: 32, fontWeight: '900' as const, letterSpacing: -0.5 },
  h1: { fontSize: 24, fontWeight: '800' as const },
  h2: { fontSize: 19, fontWeight: '800' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  bodyBold: { fontSize: 15, fontWeight: '700' as const },
  caption: { fontSize: 12, fontWeight: '500' as const },
  button: { fontSize: 16, fontWeight: '800' as const, letterSpacing: 0.3 },
};

/** TODO(spec §7): final character art. Emoji placeholders per personality and mood. */
export const CHARACTER_EMOJI: Record<Personality, string> = {
  GRANDMA: '👵',
  TRAINER: '🏋️',
  GENERAL: '🎖️',
};
export const MOOD_EMOJI: Record<CharacterMood, string> = {
  DISAPPOINTED: '😒',
  NEUTRAL: '😐',
  GRUDGING_RESPECT: '😏',
  FURIOUS: '🤬',
};

export const theme = { colors, spacing, radii, typography, personalityColors };
export type Theme = typeof theme;
