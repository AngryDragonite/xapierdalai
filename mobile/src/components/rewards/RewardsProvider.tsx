import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Animated, Modal, StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { AchievementDto, LegendaryPraiseDto, ProgressResultDto } from '../../shared';
import { api } from '../../api/client';
import { useCopy } from '../../copy/useCopy';
import { useSession } from '../../state/session';
import { colors, radii, spacing, typography } from '../../theme';
import { AppText, Button } from '../ui';
import { CharacterAvatar } from '../Character';
import { LegendaryPraiseModal } from './LegendaryPraiseModal';

type Toast = { id: number; text: string; tone?: 'info' | 'success' | 'warning' };

interface RewardsApi {
  /** Show feedback for a progress mutation result (all content from the server). */
  showResult: (result: ProgressResultDto, opts?: { completion?: boolean }) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
}

const RewardsContext = createContext<RewardsApi>({ showResult: () => {}, toast: () => {} });
export const useRewards = () => useContext(RewardsContext);

let toastSeq = 1;

export function RewardsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useCopy();
  const { refreshMe, me } = useSession();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [levelUp, setLevelUp] = useState<{ level: number | null; rank: string | null; line: string } | null>(null);
  const [legendary, setLegendary] = useState<LegendaryPraiseDto | null>(null);
  const achievementsCache = useRef<AchievementDto[] | null>(null);

  const toast = useCallback((text: string, tone: Toast['tone'] = 'info') => {
    const id = toastSeq++;
    setToasts(q => [...q, { id, text, tone }]);
    AccessibilityInfo.announceForAccessibility?.(text);
  }, []);

  const achievementTitle = useCallback(async (code: string) => {
    try {
      if (!achievementsCache.current?.some(a => a.code === code))
        achievementsCache.current = await api.get<AchievementDto[]>('/gamification/achievements');
      return achievementsCache.current?.find(a => a.code === code)?.title ?? code;
    } catch {
      return code;
    }
  }, []);

  const showResult = useCallback(
    (result: ProgressResultDto, opts?: { completion?: boolean }) => {
      if (result.duplicate) {
        toast('Już policzone wcześniej – nic się nie zmieniło.', 'info');
        return;
      }
      const r = result.rewards;
      const parts: string[] = [];
      if (opts?.completion) parts.push(t('taskCompleted'));
      if (r.xpGained > 0) parts.push(`+${r.xpGained} XP`);
      if (r.xpCapped) parts.push('Dzienny limit XP osiągnięty – część XP nie została naliczona.');
      if (parts.length) toast(parts.join('\n'), r.xpCapped ? 'warning' : 'success');
      r.achievementsUnlocked.forEach(code => {
        achievementTitle(code).then(title => toast(`Osiągnięcie: ${title}`, 'success'));
      });
      if (r.leveledUp) setLevelUp({ level: r.newLevel, rank: r.newRank, line: t('levelUp') });
      if (r.legendaryPraise) setLegendary(r.legendaryPraise);
      if (r.leveledUp || r.legendaryPraise || r.xpGained > 0) refreshMe().catch(() => undefined);
    },
    [t, toast, achievementTitle, refreshMe],
  );

  // Legendary praise sent from the admin panel: shown once (on start, on return to the app and when the
  // push arrives while the app is open), then acknowledged so it never shows again.
  const [pendingAck, setPendingAck] = useState(false);
  const signedIn = !!me;
  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    const check = () =>
      api
        .get<{ praise: LegendaryPraiseDto | null }>('/gamification/legendary/pending')
        .then(r => {
          if (alive && r?.praise) {
            setLegendary(r.praise);
            setPendingAck(true);
          }
        })
        .catch(() => undefined);
    check();
    const sub = AppState.addEventListener('change', s => {
      if (s === 'active') check();
    });
    let unsubPush: () => void = () => {};
    try {
      const messaging = require('@react-native-firebase/messaging') as typeof import('@react-native-firebase/messaging');
      unsubPush = messaging.onMessage(messaging.getMessaging(), msg => {
        if (msg?.data?.type === 'LEGENDARY_PRAISE') check();
      });
    } catch {
      /* Firebase not configured */
    }
    return () => {
      alive = false;
      sub.remove();
      unsubPush();
    };
  }, [signedIn]);

  const closeLegendary = useCallback(() => {
    setLegendary(null);
    if (pendingAck) {
      setPendingAck(false);
      api.post('/gamification/legendary/ack', {}).catch(() => undefined);
      refreshMe().catch(() => undefined);
    }
  }, [pendingAck, refreshMe]);

  const value = useMemo(() => ({ showResult, toast }), [showResult, toast]);

  return (
    <RewardsContext.Provider value={value}>
      {children}
      <ToastHost toasts={toasts} onDone={id => setToasts(q => q.filter(x => x.id !== id))} />
      {/* legendary praise has priority; level-up modal shows after it is closed */}
      {legendary ? (
        <LegendaryPraiseModal praise={legendary} username={me?.profile.username ?? ''} onClose={closeLegendary} />
      ) : levelUp ? (
        <LevelUpModal {...levelUp} personality={me?.settings.personality ?? 'TRAINER'} onClose={() => setLevelUp(null)} />
      ) : null}
    </RewardsContext.Provider>
  );
}

function ToastHost({ toasts, onDone }: { toasts: Toast[]; onDone: (id: number) => void }) {
  const insets = useSafeAreaInsets();
  const current = toasts[0];
  if (!current) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { paddingTop: insets.top + spacing.sm, alignItems: 'center' }]}>
      <ToastView key={current.id} toast={current} onDone={() => onDone(current.id)} />
    </View>
  );
}

function ToastView({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(a, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(2600),
      Animated.timing(a, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start(() => onDone());
  }, [a, onDone]);
  const bg = toast.tone === 'warning' ? colors.warning : toast.tone === 'success' ? colors.success : colors.surfaceAlt;
  const fg = toast.tone === 'info' ? colors.text : colors.primaryText;
  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={[
        styles.toast,
        { backgroundColor: bg, opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [-20, 0] }) }] },
      ]}>
      <Text style={[typography.bodyBold, { color: fg }]}>{toast.text}</Text>
    </Animated.View>
  );
}

function LevelUpModal({
  level,
  rank,
  line,
  personality,
  onClose,
}: {
  level: number | null;
  rank: string | null;
  line: string;
  personality: 'GRANDMA' | 'TRAINER' | 'GENERAL';
  onClose: () => void;
}) {
  const scale = useRef(new Animated.Value(0.6)).current;
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then(reduce => {
        if (reduce) scale.setValue(1);
        else Animated.spring(scale, { toValue: 1, useNativeDriver: true, bounciness: 14 }).start();
      });
  }, [scale]);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.levelCard, { transform: [{ scale }] }]} accessibilityViewIsModal>
          <CharacterAvatar personality={personality} mood="GRUDGING_RESPECT" size={88} />
          <AppText variant="display" style={{ color: colors.accent, marginTop: spacing.md }}>
            {level != null ? `Poziom ${level}` : 'Awans'}
          </AppText>
          {rank ? <AppText variant="h2">{rank}</AppText> : null}
          <AppText style={{ textAlign: 'center', marginVertical: spacing.md }}>{line}</AppText>
          <Button title="No dobra" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  toast: { maxWidth: '92%', paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radii.md, elevation: 6 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  levelCard: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.xl, alignItems: 'center', alignSelf: 'stretch', borderWidth: 2, borderColor: colors.accent },
});
