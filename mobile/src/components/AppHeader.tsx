import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing, typography } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';

/**
 * App-styled stack header (replaces the native-stack header on every pushed screen).
 * Title comes from the screen's `title` option (also when set later via navigation.setOptions);
 * an optional `headerRight` option renders on the right.
 */
export function AppHeader({ navigation, options, route, back }: NativeStackHeaderProps) {
  const insets = useSafeAreaInsets();
  const title = typeof options.title === 'string' ? options.title : route.name;
  const right = options.headerRight?.({ canGoBack: !!back, tintColor: colors.text });
  return (
    <View style={[styles.bar, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        {back ? (
          <Pressable
            onPress={navigation.goBack}
            accessibilityRole="button"
            accessibilityLabel="Wstecz"
            hitSlop={12}
            style={({ pressed }) => [styles.back, pressed && { backgroundColor: colors.surfaceAlt }]}>
            <Icon name="chevronLeft" size={24} color={colors.text} />
          </Pressable>
        ) : (
          <View style={styles.spacer} />
        )}
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        <View style={styles.right}>{right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.bg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  row: { height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.sm, gap: spacing.xs },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  spacer: { width: spacing.sm },
  title: { ...typography.h2, color: colors.text, flex: 1 },
  right: { minWidth: 40, alignItems: 'flex-end', justifyContent: 'center' },
});
