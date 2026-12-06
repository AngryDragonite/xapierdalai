import React, { useCallback, useState, useEffect } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { DashboardDto } from '../../shared';
import { useApiQuery } from '../../api/useApiQuery';
import { useCopy } from '../../copy/useCopy';
import { PERSONALITY_INFO } from '../../copy';
import { CharacterAvatar } from '../../components/Character';
import { ReportContentButton } from '../../components/ReportContentButton';
import { AppText, Card, ProgressBar, Screen, SectionTitle, msToHuman } from '../../components/ui';
import { EmptyState, ErrorState, LoadingState, OfflineBanner } from '../../components/states';
import { statsFromDashboard, useProgressAction } from '../../components/useProgressAction';
import { CACHE_KEYS } from '../../state/storage';
import { useSession } from '../../state/session';
import { colors, personalityColors, radii, spacing } from '../../theme';
import { formatDate } from '../goals/goalMeta';
import { Fab } from '../goals/GoalsScreen';

const COMPLETENESS_LABEL = {
  COMPLETE: 'dane kompletne',
  PARTIAL: 'dane niekompletne',
  MISSING: 'brak danych',
  NO_PERMISSION: 'brak uprawnień',
} as const;

export default function DashboardScreen() {
  const navigation = useNavigation();
  const { t } = useCopy();
  const { offline, pendingOps, syncVersion } = useSession();
  const q = useApiQuery<DashboardDto>('/dashboard', { cacheKey: CACHE_KEYS.dashboard });
  const { reload, setData } = q;
  const progress = useProgressAction();
  const [restLine] = useState(() => t('restDay'));
  const [noComment] = useState(() => t('dashboardNoComment'));

  useFocusEffect(
    useCallback(() => {
      reload({ silent: true });
    }, [reload]),
  );
  // queued offline ops were synced → refresh
  useEffect(() => {
    if (syncVersion) reload({ silent: true });
  }, [syncVersion, reload]);

  if (q.loading) return <Screen><LoadingState /></Screen>;
  const d = q.data;
  if (!d) return <Screen><ErrorState error={q.error} onRetry={() => reload()} /></Screen>;

  const toggleItem = async (item: DashboardDto['todayItems'][number]) => {
    const action = item.checkpointId
      ? item.done
        ? ({ kind: 'uncompleteCheckpoint', goalId: item.goalId, checkpointId: item.checkpointId } as const)
        : ({ kind: 'completeCheckpoint', goalId: item.goalId, checkpointId: item.checkpointId } as const)
      : item.done
        ? ({ kind: 'uncompleteGoal', goalId: item.goalId } as const)
        : ({ kind: 'completeGoal', goalId: item.goalId } as const);
    const out = await progress(action, { stats: statsFromDashboard(d) });
    if (out.status === 'queued') {
      // optimistic: show it as toggled until the outbox syncs
      setData(prev =>
        prev ? { ...prev, todayItems: prev.todayItems.map(i => (i.goalId === item.goalId && i.checkpointId === item.checkpointId ? { ...i, done: !i.done } : i)) } : prev,
      );
    }
    if (out.status === 'done') reload({ silent: true });
  };

  const p = d.profile;
  return (
    <View style={{ flex: 1 }}>
      <Screen refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={() => reload()} tintColor={colors.primary} />}>
        <OfflineBanner offline={offline || q.stale} pending={pendingOps} />
        {q.error && !q.stale ? <ErrorState error={q.error} compact onRetry={() => reload()} /> : null}

        {d.newWeeklyReportId ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('ReportDetail', { reportId: d.newWeeklyReportId! })}
            style={{ backgroundColor: colors.accent, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.md }}>
            <AppText variant="bodyBold" style={{ color: colors.primaryText }}>
              Cotygodniowy raport kompromitacji jest już dostępny. 💀 Zobacz →
            </AppText>
          </Pressable>
        ) : null}

        {/* character + last comment */}
        <Card accent={personalityColors[d.personality]}>
          <View style={{ flexDirection: 'row', gap: spacing.md }}>
            <CharacterAvatar personality={d.personality} mood={d.mood} size={76} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" dim>
                {PERSONALITY_INFO[d.personality].name}
              </AppText>
              <AppText variant="bodyBold" style={{ marginTop: spacing.xs }}>
                {d.isRestDay ? restLine : d.lastComment?.content ?? noComment}
              </AppText>
              {d.lastComment?.isFallback ? (
                <AppText variant="caption" dim>
                  (tekst ogólny – nie analiza Twoich danych)
                </AppText>
              ) : null}
            </View>
          </View>
          {d.lastComment && !d.lastComment.isFallback ? (
            <View style={{ alignItems: 'flex-end' }}>
              <ReportContentButton targetType="AI_MESSAGE" targetId={d.lastComment.id} />
            </View>
          ) : null}
        </Card>

        {/* level / xp / streak / plan */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <AppText variant="h1">{`Poziom ${p.level}`}</AppText>
            <AppText variant="bodyBold" style={{ color: colors.accent }}>{`🔥 ${p.globalStreak} dni`}</AppText>
          </View>
          <AppText variant="caption" dim style={{ marginBottom: spacing.sm }}>
            {p.rank}
          </AppText>
          <ProgressBar value={p.xpForNextLevel > 0 ? p.xpIntoLevel / p.xpForNextLevel : 0} color={colors.accent} label="Postęp do następnego poziomu" />
          <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>{`${p.xpIntoLevel} / ${p.xpForNextLevel} XP`}</AppText>
          <View style={{ marginTop: spacing.md }}>
            <AppText variant="bodyBold">{`Plan na dziś: ${Math.round(d.todayPlanPercent)}%`}</AppText>
            <ProgressBar value={d.todayPlanPercent / 100} label="Plan na dziś" />
          </View>
        </Card>

        {/* today */}
        <SectionTitle>Dzisiaj</SectionTitle>
        {d.isRestDay ? (
          <Card>
            <AppText>{restLine}</AppText>
          </Card>
        ) : null}
        {d.todayItems.length === 0 ? (
          <EmptyState kind="emptyGoals" />
        ) : (
          <Card>
            {d.todayItems.map(item => (
              <Pressable
                key={`${item.goalId}-${item.checkpointId ?? 'g'}`}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: item.done }}
                accessibilityLabel={item.title}
                onPress={() => toggleItem(item)}
                onLongPress={() => navigation.navigate('GoalDetail', { goalId: item.goalId })}
                style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm }}>
                <AppText style={{ fontSize: 22, marginRight: spacing.md }}>{item.done ? '✅' : '⬜'}</AppText>
                <AppText style={{ flex: 1, textDecorationLine: item.done ? 'line-through' : 'none' }} dim={item.done}>
                  {item.title}
                </AppText>
              </Pressable>
            ))}
            <AppText variant="caption" dim>
              Przytrzymaj, aby otworzyć cel.
            </AppText>
          </Card>
        )}

        {d.upcomingDeadlines.length > 0 && (
          <>
            <SectionTitle>Nadchodzące terminy</SectionTitle>
            <Card>
              {d.upcomingDeadlines.map(u => (
                <Pressable
                  key={u.goalId}
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('GoalDetail', { goalId: u.goalId })}
                  style={{ flexDirection: 'row', paddingVertical: spacing.xs }}>
                  <AppText style={{ flex: 1 }}>{u.title}</AppText>
                  <AppText variant="bodyBold" style={{ color: colors.warning }}>
                    {formatDate(u.deadline)}
                  </AppText>
                </Pressable>
              ))}
            </Card>
          </>
        )}

        <SectionTitle>Screen time dziś</SectionTitle>
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Tabs', { screen: 'ScreenTime' })}>
          <Card>
            {d.screenTimeToday ? (
              <>
                <AppText variant="h1">{msToHuman(d.screenTimeToday.totalMs)}</AppText>
                <AppText variant="caption" dim>
                  {COMPLETENESS_LABEL[d.screenTimeToday.completeness]}
                </AppText>
              </>
            ) : (
              <AppText dim>Brak danych screen time. Dostęp włączysz w ustawieniach (opcjonalnie).</AppText>
            )}
            {d.exceededLimits.map(l => (
              <AppText key={l.packageName} style={{ color: colors.danger, marginTop: spacing.xs }}>
                {`⚠️ ${l.label}: ${l.usedMinutes}/${l.limitMinutes} min`}
              </AppText>
            ))}
          </Card>
        </Pressable>
      </Screen>
      <Fab onPress={() => navigation.navigate('GoalEditor', {})} />
    </View>
  );
}
