import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import type { CharacterMood, Personality } from '../shared';
import { colors } from '../theme';

/**
 * XapierdalAI icon set – one style everywhere: 24×24 grid, 2px rounded strokes, no fills except small
 * dots/accents, colour from props (theme). Replaces UI emoji. Characters are placeholders until the
 * final art (TODO(spec §7/§20)).
 */
type Draw = (c: string) => React.ReactNode;
const dot = (cx: number, cy: number, c: string, r = 1.3) => <Circle cx={cx} cy={cy} r={r} fill={c} stroke="none" />;

const ICONS = {
  // ── navigation
  home: () => (
    <>
      <Path d="M3 10.5 12 3l9 7.5" />
      <Path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9" />
    </>
  ),
  target: c => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={12} cy={12} r={5} />
      {dot(12, 12, c, 1.6)}
    </>
  ),
  phone: () => (
    <>
      <Rect x={6} y={2} width={12} height={20} rx={2.5} />
      <Line x1={11} y1={18} x2={13} y2={18} />
    </>
  ),
  phoneOff: () => (
    <>
      <Path d="M8.5 2.5H16A2 2 0 0 1 18 4.5v10" />
      <Path d="M6 6v13.5A2.5 2.5 0 0 0 8.5 22h7a2.5 2.5 0 0 0 2.3-1.5" />
      <Line x1={3} y1={3} x2={21} y2={21} />
    </>
  ),
  users: () => (
    <>
      <Circle cx={9} cy={8} r={3.5} />
      <Path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" />
      <Path d="M15.5 4.8a3.2 3.2 0 0 1 0 6.4" />
      <Path d="M17 14.3c2.6.5 4.5 2.6 4.5 5.7" />
    </>
  ),
  user: () => (
    <>
      <Circle cx={12} cy={8} r={4} />
      <Path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
    </>
  ),
  skull: c => (
    <>
      <Path d="M12 3c-4.4 0-8 3.1-8 7.2 0 2.3 1.1 4.2 2.9 5.4V19a1 1 0 0 0 1 1h8.2a1 1 0 0 0 1-1v-3.4c1.8-1.2 2.9-3.1 2.9-5.4C20 6.1 16.4 3 12 3z" />
      {dot(9, 11, c, 1.7)}
      {dot(15, 11, c, 1.7)}
      <Line x1={10.5} y1={17.5} x2={10.5} y2={20} />
      <Line x1={13.5} y1={17.5} x2={13.5} y2={20} />
    </>
  ),
  // ── states
  checkOn: c => (
    <>
      <Rect x={3} y={3} width={18} height={18} rx={5} fill={c} fillOpacity={0.18} />
      <Path d="M7.5 12.5l3 3 6-6.5" />
    </>
  ),
  checkOff: () => <Rect x={3} y={3} width={18} height={18} rx={5} />,
  warning: c => (
    <>
      <Path d="M12 3.5 2.5 20h19L12 3.5z" />
      <Line x1={12} y1={10} x2={12} y2={14} />
      {dot(12, 17, c, 1.1)}
    </>
  ),
  flame: () => (
    <>
      <Path d="M12 22c4 0 7-2.8 7-6.8 0-3.2-1.8-5.6-3.6-7.6-.4 1.6-1.3 2.8-2.6 3.4C13 7.4 11.4 4.2 9 2c.2 3-1.3 5.2-2.9 7.1C4.9 10.6 5 12.9 5 15.2 5 19.2 8 22 12 22z" />
      <Path d="M12 22c-1.7 0-3-1.3-3-3 0-1.9 1.5-3 3-4.5 1.5 1.5 3 2.6 3 4.5 0 1.7-1.3 3-3 3z" />
    </>
  ),
  chevronRight: () => <Path d="M9 5l7 7-7 7" />,
  chevronLeft: () => <Path d="M15 5l-7 7 7 7" />,
  close: () => <Path d="M6 6l12 12M18 6 6 18" />,
  check: () => <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  info: c => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 11v5" />
      {dot(12, 7.8, c)}
    </>
  ),
  flag: () => (
    <>
      <Path d="M5 21V4" />
      <Path d="M5 4h11l-2 4 2 4H5" />
    </>
  ),
  trash: () => (
    <>
      <Path d="M4 7h16M10 11v6M14 11v6" />
      <Path d="M6 7l1 13h10l1-13M9 7V4h6v3" />
    </>
  ),
  refresh: () => (
    <>
      <Path d="M20 11a8 8 0 0 0-14.5-4.5L4 8" />
      <Path d="M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16" />
      <Path d="M20 20v-4h-4" />
    </>
  ),
  // ── goal types
  repeat: () => (
    <>
      <Path d="M17 2.5l3 3-3 3" />
      <Path d="M4 11V9.5a4 4 0 0 1 4-4h12" />
      <Path d="M7 21.5l-3-3 3-3" />
      <Path d="M20 13v1.5a4 4 0 0 1-4 4H4" />
    </>
  ),
  trendUp: () => (
    <>
      <Path d="M3 17l6-6 4 4 8-8" />
      <Path d="M15 7h6v6" />
    </>
  ),
  timer: () => (
    <>
      <Circle cx={12} cy={13.5} r={7.5} />
      <Path d="M12 13.5V10" />
      <Path d="M9.5 2.5h5" />
      <Path d="M18.5 6.5 20 5" />
    </>
  ),
  // ── settings
  mask: () => (
    <>
      <Path d="M5 4h14v7a7 7 0 0 1-14 0V4z" />
      <Path d="M8 9.5c.6-.7 1.9-.7 2.5 0" />
      <Path d="M13.5 9.5c.6-.7 1.9-.7 2.5 0" />
      <Path d="M9 13.5c1.6 1.6 4.4 1.6 6 0" />
    </>
  ),
  bell: () => (
    <>
      <Path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15L6 16z" />
      <Path d="M10 21h4" />
    </>
  ),
  lock: () => (
    <>
      <Rect x={5} y={10.5} width={14} height={10.5} rx={2.5} />
      <Path d="M8 10.5v-3a4 4 0 0 1 8 0v3" />
      <Line x1={12} y1={14.5} x2={12} y2={17} />
    </>
  ),
  // ── rewards
  trophy: () => (
    <>
      <Path d="M7 4h10v5a5 5 0 0 1-10 0V4z" />
      <Path d="M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11" />
      <Path d="M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5" />
      <Path d="M12 14v3.5" />
      <Path d="M8.5 21h7" />
      <Path d="M10 17.5h4l.5 3.5h-5l.5-3.5z" />
    </>
  ),
  medal: () => (
    <>
      <Path d="M8.5 10.5 6 3h4l2 5" />
      <Path d="M15.5 10.5 18 3h-4l-2 5" />
      <Circle cx={12} cy={15} r={5.5} />
      <Path d="M12 12.3l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2-1.45-1.4 2-.3z" />
    </>
  ),
  // ── moods
  moodNeutral: c => (
    <>
      <Circle cx={12} cy={12} r={9} />
      {dot(9, 10, c)}
      {dot(15, 10, c)}
      <Path d="M9 15.5h6" />
    </>
  ),
  moodDisappointed: () => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M7.5 10h3" />
      <Path d="M13.5 10h3" />
      <Path d="M9 16.5c1.8-1.3 4.2-1.3 6 0" />
    </>
  ),
  moodSmirk: c => (
    <>
      <Circle cx={12} cy={12} r={9} />
      {dot(9, 10, c)}
      {dot(15, 10, c)}
      <Path d="M13.5 7l3-1" />
      <Path d="M9.5 15.5c2 .8 4 .4 5.5-1.5" />
    </>
  ),
  moodFurious: c => (
    <>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M7 8l3.5 1.5" />
      <Path d="M17 8l-3.5 1.5" />
      {dot(9, 11.5, c)}
      {dot(15, 11.5, c)}
      <Path d="M8.5 17l1.75-1.5L12 17l1.75-1.5L15.5 17" />
    </>
  ),
  // ── characters (placeholders until final art)
  grandma: c => (
    <>
      <Circle cx={12} cy={4.6} r={2.1} />
      <Path d="M5.5 12.5c0-4 2.9-6.3 6.5-6.3s6.5 2.3 6.5 6.3" />
      <Path d="M5.5 12.5a6.5 6.5 0 0 0 13 0" />
      <Circle cx={9.5} cy={13} r={1.8} />
      <Circle cx={14.5} cy={13} r={1.8} />
      <Path d="M11.3 13h1.4" />
      <Path d="M10.5 16.6c.9.6 2.1.6 3 0" />
      {dot(9.5, 13, c, 0.6)}
      {dot(14.5, 13, c, 0.6)}
    </>
  ),
  trainer: c => (
    <>
      <Circle cx={12} cy={12.5} r={7.5} />
      <Path d="M4.8 10h14.4" />
      <Path d="M19.2 10l2.3-1.6" />
      <Path d="M19.2 10l2.1 1.9" />
      <Path d="M8.3 12.4l2.2.6" />
      <Path d="M15.7 12.4l-2.2.6" />
      {dot(9.6, 14.2, c)}
      {dot(14.4, 14.2, c)}
      <Path d="M9.7 17.6h4.6" />
    </>
  ),
  general: c => (
    <>
      <Path d="M3.5 9.5C3.5 6.5 7.3 4 12 4s8.5 2.5 8.5 5.5z" />
      <Path d="M5 9.5h14l-1.2 2.2H6.2z" />
      <Path d="M12 5.6l.6 1.2 1.3.2-.95.9.25 1.3-1.2-.65-1.2.65.25-1.3-.95-.9 1.3-.2z" fill={c} stroke="none" />
      <Path d="M6.5 11.7v1.3a5.5 5.5 0 0 0 11 0v-1.3" />
      {dot(9.8, 13.6, c)}
      {dot(14.2, 13.6, c)}
      <Path d="M9 16.6c1-.8 2-.8 3 0 1-.8 2-.8 3 0" />
    </>
  ),
} satisfies Record<string, Draw>;

export type IconName = keyof typeof ICONS;

export const CHARACTER_ICON: Record<Personality, IconName> = { GRANDMA: 'grandma', TRAINER: 'trainer', GENERAL: 'general' };
export const MOOD_ICON: Record<CharacterMood, IconName> = {
  DISAPPOINTED: 'moodDisappointed',
  NEUTRAL: 'moodNeutral',
  GRUDGING_RESPECT: 'moodSmirk',
  FURIOUS: 'moodFurious',
};

export function Icon({
  name,
  size = 24,
  color = colors.text,
  strokeWidth = 2,
  style,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={style} accessible={false} importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <G fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
          {(ICONS[name] as Draw)(color)}
        </G>
      </Svg>
    </View>
  );
}
