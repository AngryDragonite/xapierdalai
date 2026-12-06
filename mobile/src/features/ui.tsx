/**
 * Small local UI kit for mobile-features screens (plain RN Views + Animated).
 * TODO(spec §20 / §5 "identyfikacja wizualna"): switch colors to mobile-core's theme once it exists –
 * kept local so these screens do not break while src/theme is being built in parallel.
 */
import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../components/Text';
import type { StyleProp, ViewStyle } from 'react-native';
import { copy, describeError } from './copy';
import type { BadgeTone } from './completeness';

export const colors = {
  bg: '#111018',
  card: '#1c1a26',
  cardAlt: '#262335',
  text: '#f4f2ff',
  textDim: '#a9a4c2',
  accent: '#ff4d6d',
  ok: '#3ddc97',
  warn: '#ffb020',
  bad: '#ff5c5c',
  muted: '#6f6a88',
  border: '#34304a',
};

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, paddingBottom: 48, gap: 12 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 8 },
  h1: { color: colors.text, fontSize: 24, fontWeight: '800' },
  h2: { color: colors.text, fontSize: 18, fontWeight: '700' },
  h3: { color: colors.text, fontSize: 15, fontWeight: '700' },
  text: { color: colors.text, fontSize: 14, lineHeight: 20 },
  dim: { color: colors.textDim, fontSize: 13, lineHeight: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: colors.cardAlt,
    color: colors.text,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
});

type BtnKind = 'primary' | 'secondary' | 'danger' | 'ghost';
export function Btn(props: {
  title: string;
  onPress: () => void;
  kind?: BtnKind;
  busy?: boolean;
  disabled?: boolean;
  small?: boolean;
  testID?: string;
  accessibilityLabel?: string;
}) {
  const { kind = 'primary', busy, disabled, small } = props;
  const bg = kind === 'primary' ? colors.accent : kind === 'danger' ? colors.bad : kind === 'secondary' ? colors.cardAlt : 'transparent';
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.title}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      disabled={disabled || busy}
      onPress={props.onPress}
      style={({ pressed }) => [
        {
          backgroundColor: bg,
          borderRadius: 10,
          paddingHorizontal: small ? 10 : 14,
          paddingVertical: small ? 6 : 10,
          opacity: disabled ? 0.5 : pressed ? 0.75 : 1,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: kind === 'ghost' ? 1 : 0,
          borderColor: colors.border,
        },
      ]}>
      {busy ? (
        <ActivityIndicator color={colors.text} size="small" />
      ) : (
        <Text style={{ color: colors.text, fontWeight: '700', fontSize: small ? 12 : 14 }}>{props.title}</Text>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

const toneColor = (t: BadgeTone) => (t === 'ok' ? colors.ok : t === 'warn' ? colors.warn : t === 'bad' ? colors.bad : colors.muted);
export function Badge({ label, tone = 'muted', testID }: { label: string; tone?: BadgeTone; testID?: string }) {
  return (
    <View testID={testID} style={{ alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, borderWidth: 1, borderColor: toneColor(tone) }}>
      <Text style={{ color: toneColor(tone), fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

export function LoadingView({ text = copy.common.loading }: { text?: string }) {
  return (
    <View style={{ padding: 24, alignItems: 'center', gap: 12 }}>
      <ActivityIndicator color={colors.accent} />
      <Text style={[s.dim, { textAlign: 'center' }]}>{text}</Text>
    </View>
  );
}

/** Humor + technical details + retry (spec §20). */
export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { headline, details } = describeError(error);
  return (
    <Card style={{ borderWidth: 1, borderColor: colors.bad }}>
      <Text style={s.h3}>{headline}</Text>
      <Text style={s.dim} selectable>
        {details}
      </Text>
      {onRetry ? <Btn title={copy.common.retry} kind="secondary" small onPress={onRetry} /> : null}
    </Card>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={{ paddingVertical: 16, gap: 4 }}>
      <Text style={[s.text, { textAlign: 'center', fontWeight: '600' }]}>{title}</Text>
      {hint ? <Text style={[s.dim, { textAlign: 'center' }]}>{hint}</Text> : null}
    </View>
  );
}

export function Segmented<T extends string>(props: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {props.options.map(o => {
        const active = o.key === props.value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => props.onChange(o.key)}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: active ? colors.accent : colors.cardAlt,
            }}>
            <Text style={{ color: colors.text, fontWeight: active ? '700' : '500', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Horizontal bar 0..1, animated with RN Animated (no native driver: width). */
export function Bar({ value, color = colors.accent, overflow }: { value: number; color?: string; overflow?: boolean }) {
  const v = Math.max(0, Math.min(1, value));
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(anim, { toValue: v, duration: 400, useNativeDriver: false }).start();
  }, [anim, v]);
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, overflow: 'hidden' }}>
      <Animated.View
        style={{
          height: 8,
          borderRadius: 4,
          backgroundColor: overflow ? colors.bad : color,
          width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }),
        }}
      />
    </View>
  );
}
