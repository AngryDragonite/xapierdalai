import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  View,
  type PressableProps,
  type ScrollViewProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text } from './Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, radii, spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';

type Variant = keyof typeof typography;

export function AppText({ variant = 'body', dim, style, ...rest }: TextProps & { variant?: Variant; dim?: boolean }) {
  return <Text {...rest} style={[typography[variant], { color: dim ? colors.textDim : colors.text }, style]} />;
}

export function Screen({
  children,
  scroll = true,
  edges = ['top'],
  contentStyle,
  ...scrollProps
}: {
  children: React.ReactNode;
  scroll?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  contentStyle?: StyleProp<ViewStyle>;
} & ScrollViewProps) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.content, contentStyle]} keyboardShouldPersistTaps="handled" {...scrollProps}>
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1 }, contentStyle]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
  accessibilityLabel,
  small,
  ...rest
}: {
  title: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
} & Omit<PressableProps, 'onPress' | 'style' | 'disabled'>) {
  const bg =
    variant === 'primary' ? colors.primary : variant === 'danger' ? colors.danger : variant === 'secondary' ? colors.surfaceAlt : 'transparent';
  const fg = variant === 'primary' || variant === 'danger' ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!(disabled || loading), busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        variant === 'ghost' && styles.buttonGhost,
        style,
      ]}
      {...rest}>
      {loading ? <ActivityIndicator color={fg} /> : <Text style={[typography.button, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Card({ children, style, accent }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; accent?: string }) {
  return <View style={[styles.card, accent ? { borderColor: accent } : null, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <View style={styles.sectionTitle}>
      <AppText variant="h2" accessibilityRole="header" style={{ flex: 1 }}>
        {children}
      </AppText>
      {right}
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.row, style]}>{children}</View>;
}

/** Icon + text in one row (replaces "🔥 5 dni"-style emoji strings). */
export function IconLabel({
  icon,
  children,
  variant = 'body',
  dim,
  color,
  size = 16,
  style,
}: {
  icon: IconName;
  children: React.ReactNode;
  variant?: Variant;
  dim?: boolean;
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const c = color ?? (dim ? colors.textDim : colors.text);
  return (
    <View style={[styles.iconLabel, style]}>
      <Icon name={icon} size={size} color={c} />
      <AppText variant={variant} dim={dim} style={color ? { color } : undefined}>
        {children}
      </AppText>
    </View>
  );
}

export function Chip({ label, selected, onPress, accessibilityLabel, icon }: { label: string; selected?: boolean; onPress?: () => void; accessibilityLabel?: string; icon?: IconName }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
      style={[styles.chip, icon && styles.iconLabel, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
      {icon ? <Icon name={icon} size={14} color={selected ? colors.primaryText : colors.text} /> : null}
      <Text style={[typography.caption, { color: selected ? colors.primaryText : colors.text, fontWeight: '700' }]}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map(o => (
        <Pressable
          key={String(o.value)}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
          onPress={() => onChange(o.value)}
          style={[styles.segment, o.value === value && { backgroundColor: colors.primary }]}>
          <Text style={[typography.caption, { fontWeight: '800', color: o.value === value ? colors.primaryText : colors.text }]} numberOfLines={1}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

export function ProgressBar({ value, color = colors.primary, height = 10, label }: { value: number; color?: string; height?: number; label?: string }) {
  const v = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(v * 100) }}
      style={[styles.progressTrack, { height, borderRadius: height / 2 }]}>
      <View style={{ width: `${v * 100}%`, height, borderRadius: height / 2, backgroundColor: color }} />
    </View>
  );
}

export function SwitchRow({
  label,
  description,
  value,
  onValueChange,
  disabled,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={{ flex: 1, paddingRight: spacing.md }}>
        <AppText variant="bodyBold">{label}</AppText>
        {description ? (
          <AppText variant="caption" dim>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ true: colors.primary, false: colors.border }}
        thumbColor={colors.text}
      />
    </View>
  );
}

export function Stepper({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  format,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
}) {
  const shown = format ? format(value) : String(value);
  return (
    <View style={styles.switchRow} accessible accessibilityLabel={`${label}: ${shown}`} accessibilityRole="adjustable"
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={ev => {
        if (ev.nativeEvent.actionName === 'increment') onChange(Math.min(max, value + step));
        if (ev.nativeEvent.actionName === 'decrement') onChange(Math.max(min, value - step));
      }}>
      <AppText variant="bodyBold" style={{ flex: 1 }}>
        {label}
      </AppText>
      <Pressable accessibilityLabel={`${label} mniej`} onPress={() => onChange(Math.max(min, value - step))} style={styles.stepBtn}>
        <Text style={styles.stepTxt}>−</Text>
      </Pressable>
      <AppText variant="bodyBold" style={{ minWidth: 64, textAlign: 'center' }}>
        {shown}
      </AppText>
      <Pressable accessibilityLabel={`${label} więcej`} onPress={() => onChange(Math.min(max, value + step))} style={styles.stepBtn}>
        <Text style={styles.stepTxt}>+</Text>
      </Pressable>
    </View>
  );
}

export function Field({ label, error, style, ...rest }: TextInputProps & { label: string; error?: string | null; style?: StyleProp<TextStyle> }) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <AppText variant="caption" dim style={{ marginBottom: spacing.xs }}>
        {label}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textFaint}
        style={[styles.input, error ? { borderColor: colors.danger } : null, style]}
        {...rest}
      />
      {error ? (
        <AppText variant="caption" style={{ color: colors.danger, marginTop: spacing.xs }}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export const minutesToHHMM = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const msToHuman = (ms: number) => {
  const total = Math.round(ms / 60000);
  const h = Math.floor(total / 60);
  return h > 0 ? `${h} h ${total % 60} min` : `${total} min`;
};

export const styles = StyleSheet.create({
  iconLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl * 2 },
  button: { minHeight: 50, borderRadius: radii.md, paddingHorizontal: spacing.lg, alignItems: 'center', justifyContent: 'center', marginVertical: spacing.xs },
  buttonSmall: { minHeight: 36, paddingHorizontal: spacing.md },
  buttonGhost: { borderWidth: 1, borderColor: colors.border },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, marginBottom: spacing.md, borderWidth: 1, borderColor: colors.border },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  chip: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surfaceAlt, marginRight: spacing.sm, marginBottom: spacing.sm },
  segmented: { flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 3, marginBottom: spacing.md },
  segment: { flex: 1, paddingVertical: spacing.sm, alignItems: 'center', borderRadius: radii.sm },
  progressTrack: { backgroundColor: colors.surfaceAlt, overflow: 'hidden' },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm },
  stepBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { color: colors.text, fontSize: 22, fontWeight: '800' },
  input: { backgroundColor: colors.surfaceAlt, color: colors.text, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, borderWidth: 1, borderColor: colors.border, fontSize: 16 },
});
