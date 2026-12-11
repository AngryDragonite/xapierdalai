import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Modal, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { captureRef } from 'react-native-view-shot';
import Share from 'react-native-share';
import type { LegendaryPraiseDto } from '../../shared';
import { PERSONALITY_INFO } from '../../copy';
import { colors, radii, spacing } from '../../theme';
import { Icon } from '../Icon';
import { CharacterAvatar } from '../Character';
import { AppText, Button } from '../ui';

/**
 * Legendary praise (spec §14) – the ONLY sincere praise. Text comes exclusively from the server.
 * TODO(spec §14): final animation & badge art are undecided – provisional Animated sequence below.
 */
export function LegendaryPraiseModal({ praise, username, onClose }: { praise: LegendaryPraiseDto; username: string; onClose: () => void }) {
  const shotRef = useRef<React.ComponentRef<typeof View>>(null);
  const intro = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => {
        AccessibilityInfo.announceForAccessibility?.(praise.message);
        if (reduce) {
          intro.setValue(1);
          glow.setValue(1);
          return;
        }
        Animated.sequence([
          Animated.delay(300),
          Animated.spring(intro, { toValue: 1, useNativeDriver: true, friction: 4, tension: 40 }),
        ]).start();
        loops = [
          Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true })),
          Animated.loop(
            Animated.sequence([
              Animated.timing(glow, { toValue: 1, duration: 1200, useNativeDriver: true }),
              Animated.timing(glow, { toValue: 0.3, duration: 1200, useNativeDriver: true }),
            ]),
          ),
        ];
        loops.forEach(l => l.start());
      });
    return () => loops.forEach(l => l.stop());
  }, [intro, spin, glow, praise.message]);

  const share = async () => {
    setSharing(true);
    setShareError(null);
    try {
      const uri = await captureRef(shotRef.current as never, { format: 'png', quality: 0.95 });
      await Share.open({ url: uri, type: 'image/png', message: 'XapierdalAI – Legendarna pochwała', failOnCancel: false });
    } catch (e) {
      console.log('[legendary] share failed', e);
      setShareError('Nie udało się udostępnić. Spróbuj ponownie.');
    } finally {
      setSharing(false);
    }
  };

  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const scale = intro.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] });

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={s.root}>
        <View ref={shotRef} collapsable={false} style={s.shot}>
          <View style={s.badgeWrap}>
            <Animated.View style={[s.rays, { opacity: glow, transform: [{ rotate }] }]}>
              <Text style={s.raysText}>✦ ✧ ✦ ✧ ✦ ✧ ✦ ✧</Text>
            </Animated.View>
            <Animated.View style={[s.badge, { transform: [{ scale }] }]} accessibilityLabel="Odznaka legendarnej pochwały">
              <CharacterAvatar personality={praise.personality} mood="GRUDGING_RESPECT" size={84} />
              <Icon name="medal" size={30} color={colors.legendary} style={{ marginTop: -4 }} />
            </Animated.View>
          </View>
          <AppText variant="caption" style={{ color: colors.legendary, letterSpacing: 3, marginTop: spacing.lg }}>
            LEGENDARNA POCHWAŁA
          </AppText>
          <AppText variant="h1" style={{ textAlign: 'center', marginVertical: spacing.md }}>
            {praise.message}
          </AppText>
          <AppText variant="caption" dim>
            {`— ${PERSONALITY_INFO[praise.personality].name}, dla ${username}`}
          </AppText>
          <AppText variant="caption" dim>
            {new Date(praise.unlockedAt).toLocaleDateString('pl-PL')}
          </AppText>
        </View>
        {shareError ? (
          <AppText variant="caption" style={{ color: colors.danger, textAlign: 'center' }}>
            {shareError}
          </AppText>
        ) : null}
        <Button title="Udostępnij" onPress={share} loading={sharing} style={{ alignSelf: 'stretch' }} />
        <Button title="Zamknij" variant="ghost" onPress={onClose} style={{ alignSelf: 'stretch' }} />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#07070A', justifyContent: 'center', padding: spacing.xl },
  shot: { alignItems: 'center', padding: spacing.xl, backgroundColor: '#07070A', borderRadius: radii.lg, borderWidth: 2, borderColor: colors.legendary, marginBottom: spacing.lg },
  badgeWrap: { width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },
  rays: { position: 'absolute', width: 200, height: 200, alignItems: 'center', justifyContent: 'center' },
  raysText: { color: colors.legendary, fontSize: 28, letterSpacing: 6 },
  badge: { width: 140, height: 140, borderRadius: 70, backgroundColor: '#1D1606', borderWidth: 4, borderColor: colors.legendary, alignItems: 'center', justifyContent: 'center' },
});
