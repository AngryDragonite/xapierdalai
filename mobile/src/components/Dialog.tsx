import React, { useEffect, useState } from 'react';
import { BackHandler, Modal, Pressable, StyleSheet, View } from 'react-native';
import { colors, radii, spacing, typography } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { Button } from './ui';

/**
 * App-styled replacement for react-native's Alert.alert (respects "tryb z cenzurą", dark theme, app icons).
 * Imperative and global so it works from hooks/helpers too: `appAlert(title, message, buttons)` has the
 * same shape as Alert.alert; `confirm` / `notify` / `choose` are promise helpers on top of it.
 * Rendered by <DialogHost /> mounted once in App.tsx.
 */
export type DialogButton = { text: string; style?: 'default' | 'cancel' | 'destructive'; onPress?: () => void };
type DialogSpec = { title: string; message?: string; buttons: DialogButton[]; icon?: IconName; tone?: 'default' | 'danger' };

let queue: DialogSpec[] = [];
const listeners = new Set<(d: DialogSpec | null) => void>();
const emit = () => listeners.forEach(l => l(queue[0] ?? null));

export function appAlert(title: string, message?: string, buttons?: DialogButton[], opts?: { icon?: IconName }) {
  const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
  const tone = list.some(b => b.style === 'destructive') ? 'danger' : 'default';
  queue = [...queue, { title, message, buttons: list, icon: opts?.icon, tone }];
  emit();
}

/** Resolves true on confirm, false on cancel / back. */
export function confirm(opts: { title: string; message?: string; confirmText?: string; cancelText?: string; destructive?: boolean }) {
  return new Promise<boolean>(resolve => {
    appAlert(opts.title, opts.message, [
      { text: opts.cancelText ?? 'Anuluj', style: 'cancel', onPress: () => resolve(false) },
      { text: opts.confirmText ?? 'OK', style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}

export function notify(title: string, message?: string, icon?: IconName) {
  return new Promise<void>(resolve => appAlert(title, message, [{ text: 'OK', onPress: resolve }], { icon }));
}

/** Pick one of `options`; resolves null when cancelled. */
export function choose(opts: { title: string; message?: string; options: string[]; cancelText?: string }) {
  return new Promise<string | null>(resolve => {
    appAlert(opts.title, opts.message, [
      ...opts.options.map(o => ({ text: o, onPress: () => resolve(o) })),
      { text: opts.cancelText ?? 'Anuluj', style: 'cancel' as const, onPress: () => resolve(null) },
    ]);
  });
}

/** Test helper. */
export function __resetDialogs() {
  queue = [];
  emit();
}

function close(button?: DialogButton) {
  queue = queue.slice(1);
  emit();
  button?.onPress?.();
}

export function DialogHost() {
  const [current, setCurrent] = useState<DialogSpec | null>(queue[0] ?? null);
  useEffect(() => {
    listeners.add(setCurrent);
    return () => {
      listeners.delete(setCurrent);
    };
  }, []);
  useEffect(() => {
    if (!current) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      close(current.buttons.find(b => b.style === 'cancel'));
      return true;
    });
    return () => sub.remove();
  }, [current]);

  if (!current) return null;
  const cancel = current.buttons.find(b => b.style === 'cancel');
  const actions = current.buttons.filter(b => b !== cancel);
  // many options (e.g. report reasons) → stacked list; 1–2 actions → row of buttons
  const stacked = actions.length > 1 || current.buttons.length > 2;
  const icon: IconName = current.icon ?? (current.tone === 'danger' ? 'warning' : 'info');
  const accent = current.tone === 'danger' ? colors.danger : colors.primary;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => close(cancel)}>
      <Pressable style={styles.backdrop} onPress={() => (cancel ? close(cancel) : undefined)} accessibilityLabel="Zamknij">
        <Pressable style={styles.card} onPress={() => undefined} accessibilityViewIsModal>
          <View style={[styles.iconWrap, { borderColor: accent }]}>
            <Icon name={icon} size={26} color={accent} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {current.title}
          </Text>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          <View style={stacked ? styles.stack : styles.row}>
            {stacked ? (
              <>
                {actions.map(b => (
                  <Button key={b.text} title={b.text} variant={b.style === 'destructive' ? 'danger' : 'secondary'} onPress={() => close(b)} />
                ))}
                {cancel ? <Button title={cancel.text} variant="ghost" onPress={() => close(cancel)} /> : null}
              </>
            ) : (
              <>
                {cancel ? <Button title={cancel.text} variant="secondary" style={styles.flex} onPress={() => close(cancel)} /> : null}
                {actions.map(b => (
                  <Button key={b.text} title={b.text} variant={b.style === 'destructive' ? 'danger' : 'primary'} style={styles.flex} onPress={() => close(b)} />
                ))}
              </>
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.xl },
  card: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, padding: spacing.xl, gap: spacing.md },
  iconWrap: { width: 52, height: 52, borderRadius: 26, borderWidth: 2, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  title: { ...typography.h2, color: colors.text },
  message: { ...typography.body, color: colors.textDim, lineHeight: 21 },
  row: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  stack: { gap: spacing.sm, marginTop: spacing.sm },
  flex: { flex: 1 },
});
