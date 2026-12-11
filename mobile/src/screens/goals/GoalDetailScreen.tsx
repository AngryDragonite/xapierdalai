import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';
import type { GoalCycleDto, GoalDto, GoalStatus, ProgressEntryDto, ProgressEntryKind } from '../../shared';
import { api, describeError } from '../../api/client';
import { useApiQuery } from '../../api/useApiQuery';
import { AppText, Button, Card, Field, IconLabel, ProgressBar, Screen, SectionTitle } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ErrorState, LoadingState, OfflineBanner } from '../../components/states';
import { cachedTodayStats, useProgressAction } from '../../components/useProgressAction';
import type { ProgressAction } from '../../state/progress';
import { PROVISIONAL_REST_DAYS_WINDOW_DAYS } from '../../state/provisional';
import { useSession } from '../../state/session';
import type { RootStackParamList } from '../../navigation/types';
import { colors, spacing } from '../../theme';
import { goalSubtitle } from './GoalCard';
import { PERIOD_LABEL, STATUS_LABEL, VISIBILITY_INFO, WEEKDAYS, formatDate, localDate } from './goalMeta';
import { appAlert } from '../../components/Dialog';

type Props = NativeStackScreenProps<RootStackParamList, 'GoalDetail'>;

const KIND_LABEL: Record<ProgressEntryKind, string> = {
  CHECKPOINT_DONE: 'Checkpoint zaliczony',
  CHECKPOINT_UNDONE: 'Checkpoint cofnięty',
  VALUE_ADDED: 'Dodano postęp',
  GOAL_COMPLETED: 'Cel zaliczony',
  GOAL_UNCOMPLETED: 'Zaliczenie cofnięte',
  AUTO_SCREEN_TIME: 'Automatycznie (screen time)',
};

export default function GoalDetailScreen({ route, navigation }: Props) {
  const { goalId } = route.params;
  const { offline, pendingOps, syncVersion } = useSession();
  const q = useApiQuery<GoalDto>(`/goals/${goalId}`);
  const { reload, setData } = q;
  const progress = useProgressAction();
  const [value, setValue] = useState('');
  const [newCp, setNewCp] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  useFocusEffect(
    useCallback(() => {
      reload({ silent: true });
    }, [reload]),
  );
  // queued offline ops were synced → refresh
  useEffect(() => {
    if (syncVersion) reload({ silent: true });
  }, [syncVersion, reload]);

  const goal = q.data;
  useEffect(() => {
    if (goal) navigation.setOptions({ title: goal.title });
  }, [goal, navigation]);

  const act = async (action: ProgressAction) => {
    const stats = action.kind === 'completeGoal' || action.kind === 'completeCheckpoint' ? await cachedTodayStats() : null;
    const out = await progress(action, { stats });
    if (out.status === 'done') setData(() => out.result.goal);
    return out.status;
  };

  const mutate = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      appAlert('Nie udało się', describeError(e));
    } finally {
      setBusy(null);
    }
  };

  const setStatus = (status: GoalStatus) =>
    mutate(status, async () => {
      const g = await api.patch<GoalDto>(`/goals/${goalId}`, { status });
      setData(() => g);
    });

  const confirmArchive = () =>
    appAlert('Archiwizować cel?', 'Cel zniknie z aktywnych. Historia i statystyki zostaną.', [
      { text: 'Anuluj', style: 'cancel' },
      { text: 'Archiwizuj', onPress: () => setStatus('ARCHIVED') },
    ]);

  const confirmDelete = () =>
    appAlert('Usunąć cel?', 'Cel zniknie z listy. Tej operacji nie cofniesz z poziomu aplikacji.', [
      { text: 'Anuluj', style: 'cancel' },
      {
        text: 'Usuń',
        style: 'destructive',
        onPress: () =>
          mutate('delete', async () => {
            await api.del(`/goals/${goalId}`);
            navigation.goBack();
          }),
      },
    ]);

  if (q.loading) return <Screen edges={[]}><LoadingState /></Screen>;
  if (!goal) return <Screen edges={[]}><ErrorState error={q.error} onRetry={() => reload()} /></Screen>;

  const isActive = goal.status === 'ACTIVE';
  const canAddValue = goal.type === 'QUANTITATIVE' || goal.type === 'TIME_BASED';
  const canComplete = goal.type !== 'SCREEN_TIME_LIMIT';
  const unit = goal.unit === 'minutes' ? 'min' : goal.unit ?? '';

  return (
    <Screen edges={[]} refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={() => reload()} tintColor={colors.primary} />}>
      <OfflineBanner offline={offline} pending={pendingOps} />
      {q.error ? <ErrorState error={q.error} compact onRetry={() => reload()} /> : null}

      <Card>
        <AppText variant="h1">{goal.title}</AppText>
        <AppText variant="caption" dim>{`${goalSubtitle(goal)} · ${STATUS_LABEL[goal.status]} · ${VISIBILITY_INFO[goal.visibility].label}`}</AppText>
        {goal.description ? <AppText style={{ marginTop: spacing.sm }}>{goal.description}</AppText> : null}
        <View style={{ marginTop: spacing.md }}>
          <ProgressBar value={goal.progress} label="Postęp celu" />
          <AppText variant="bodyBold" style={{ marginTop: spacing.xs }}>{`${Math.round(goal.progress * 100)}%`}</AppText>
        </View>
        {goal.currentCycle ? (
          <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>
            {`Bieżący cykl ${formatDate(goal.currentCycle.periodStart)} – ${formatDate(goal.currentCycle.periodEnd)}: ${goal.currentCycle.achieved}/${goal.currentCycle.target}${goal.currentCycle.completed ? ' ✓' : ''}`}
          </AppText>
        ) : null}
        <IconLabel icon="flame" variant="caption" dim size={14} style={{ marginTop: spacing.xs }}>{`seria ${goal.streak.current} · rekord ${goal.streak.longest}`}</IconLabel>
        {goal.type === 'SCREEN_TIME_LIMIT' ? (
          <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>
            Postęp liczony automatycznie z danych screen time (tylko gdy dane są kompletne).
          </AppText>
        ) : null}
      </Card>

      {isActive && canComplete && (
        <Button title={goal.type === 'RECURRING' ? 'Zaliczone (ten raz)' : 'Zaliczone'} onPress={() => act({ kind: 'completeGoal', goalId })} />
      )}
      {goal.status === 'COMPLETED' && (
        <Button title="Cofnij zaliczenie" variant="secondary" onPress={() => act({ kind: 'uncompleteGoal', goalId })} />
      )}

      {isActive && canAddValue && (
        <>
          <SectionTitle>Dodaj postęp</SectionTitle>
          <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <Field label={`Ile (${unit || 'jednostek'})`} value={value} onChangeText={setValue} keyboardType="numeric" />
            </View>
            <Button
              title="Dodaj"
              style={{ marginBottom: spacing.md }}
              disabled={!(Number(value.replace(',', '.')) > 0)}
              onPress={async () => {
                const n = Number(value.replace(',', '.'));
                const st = await act({ kind: 'addValue', goalId, value: n });
                if (st === 'done' || st === 'queued') setValue('');
              }}
            />
          </View>
        </>
      )}

      {(goal.checkpoints.length > 0 || isActive) && (
        <>
          <SectionTitle>Checkpointy</SectionTitle>
          {goal.checkpoints
            .slice()
            .sort((a, b) => a.order - b.order)
            .map(cp => {
              const done = !!cp.completedAt;
              return (
                <Pressable
                  key={cp.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: done }}
                  accessibilityLabel={cp.title}
                  onPress={() => act(done ? { kind: 'uncompleteCheckpoint', goalId, checkpointId: cp.id } : { kind: 'completeCheckpoint', goalId, checkpointId: cp.id })}
                  style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.sm }}>
                  <Icon name={done ? 'checkOn' : 'checkOff'} size={24} color={done ? colors.success : colors.textDim} style={{ marginRight: spacing.md }} />
                  <AppText style={{ flex: 1, textDecorationLine: done ? 'line-through' : 'none' }} dim={done}>
                    {cp.title}
                  </AppText>
                </Pressable>
              );
            })}
          {isActive && (
            <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
              <View style={{ flex: 1 }}>
                <Field label="Nowy checkpoint" value={newCp} onChangeText={setNewCp} maxLength={120} />
              </View>
              <Button
                title="+"
                accessibilityLabel="Dodaj checkpoint"
                style={{ marginBottom: spacing.md }}
                disabled={!newCp.trim()}
                loading={busy === 'cp'}
                onPress={() =>
                  mutate('cp', async () => {
                    const g = await api.post<GoalDto>(`/goals/${goalId}/checkpoints`, { title: newCp.trim() });
                    setData(() => g);
                    setNewCp('');
                  })
                }
              />
            </View>
          )}
        </>
      )}

      {goal.recurrence || goal.type !== 'ONE_TIME' ? <RestDays goal={goal} /> : null}

      <SectionTitle right={<Button title={showHistory ? 'Ukryj' : 'Pokaż'} variant="ghost" small onPress={() => setShowHistory(v => !v)} />}>Historia</SectionTitle>
      {showHistory ? <History goalId={goalId} /> : null}

      <SectionTitle>Zarządzanie</SectionTitle>
      <Button title="Edytuj" variant="secondary" onPress={() => navigation.navigate('GoalEditor', { goalId })} />
      {goal.status === 'ACTIVE' && <Button title="Zawieś" variant="secondary" loading={busy === 'SUSPENDED'} onPress={() => setStatus('SUSPENDED')} />}
      {(goal.status === 'SUSPENDED' || goal.status === 'ARCHIVED') && (
        <Button title="Przywróć do aktywnych" variant="secondary" loading={busy === 'ACTIVE'} onPress={() => setStatus('ACTIVE')} />
      )}
      {goal.status !== 'ARCHIVED' && <Button title="Archiwizuj" variant="ghost" loading={busy === 'ARCHIVED'} onPress={confirmArchive} />}
      <Button title="Usuń cel" variant="danger" loading={busy === 'delete'} onPress={confirmDelete} />
    </Screen>
  );
}

function History({ goalId }: { goalId: string }) {
  const q = useApiQuery<{ entries: ProgressEntryDto[]; cycles: GoalCycleDto[] }>(`/goals/${goalId}/history`);
  if (q.loading) return <LoadingState />;
  if (!q.data) return <ErrorState error={q.error} onRetry={() => q.reload()} />;
  const { entries, cycles } = q.data;
  return (
    <View>
      {cycles.length > 0 && (
        <Card>
          <AppText variant="bodyBold">Cykle</AppText>
          {cycles.map(c => (
            <AppText key={c.id} variant="caption" dim>
              {`${formatDate(c.periodStart)} – ${formatDate(c.periodEnd)}: ${c.achieved}/${c.target} ${c.completed ? '✓' : '✗'}`}
            </AppText>
          ))}
        </Card>
      )}
      <Card>
        {entries.length === 0 ? <AppText dim>Brak wpisów. Zaskakujące? Nie bardzo.</AppText> : null}
        {entries.map(e => (
          <View key={e.id} style={{ flexDirection: 'row', paddingVertical: 4, opacity: e.reverted ? 0.5 : 1 }}>
            <AppText variant="caption" style={{ flex: 1 }}>
              {`${KIND_LABEL[e.kind]}${e.value != null ? ` (${e.value})` : ''}${e.reverted ? ' – cofnięte' : ''}`}
            </AppText>
            <AppText variant="caption" dim>
              {new Date(e.occurredAt).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </AppText>
          </View>
        ))}
      </Card>
    </View>
  );
}

/** Single rest days for the next N days (spec §5.2, §13). Weekly rest days are set in the editor. */
function RestDays({ goal }: { goal: GoalDto }) {
  const days = Array.from({ length: PROVISIONAL_REST_DAYS_WINDOW_DAYS }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return d;
  });
  const from = localDate(days[0]);
  const to = localDate(days[days.length - 1]);
  const q = useApiQuery<{ date: string; goalId: string | null }[]>(`/rest-days?from=${from}&to=${to}`);
  const [busy, setBusy] = useState<string | null>(null);

  const isRest = (date: string) => (q.data ?? []).some(r => r.date.slice(0, 10) === date && (r.goalId === goal.id || r.goalId === null));
  const isGlobal = (date: string) => (q.data ?? []).some(r => r.date.slice(0, 10) === date && r.goalId === null);
  const weekly = (d: Date) => goal.restWeekdays.includes(d.getDay());

  const toggle = async (date: string) => {
    setBusy(date);
    try {
      if (isRest(date)) await api.del(`/rest-days?date=${date}&goalId=${encodeURIComponent(goal.id)}`);
      else await api.put('/rest-days', { date, goalId: goal.id });
      await q.reload({ silent: true });
    } catch (e) {
      appAlert('Nie udało się zmienić dnia odpoczynku', describeError(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <SectionTitle>Dni odpoczynku</SectionTitle>
      <AppText variant="caption" dim>
        {goal.restWeekdays.length
          ? `Stałe: ${WEEKDAYS.filter(w => goal.restWeekdays.includes(w.n)).map(w => w.short).join(', ')} (zmienisz w edycji). `
          : ''}
        {`Pojedyncze dni na najbliższe ${PROVISIONAL_REST_DAYS_WINDOW_DAYS} dni:`}
      </AppText>
      {q.error && !q.data ? <ErrorState error={q.error} compact onRetry={() => q.reload()} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.sm }}>
        {days.map(d => {
          const date = localDate(d);
          const on = isRest(date) || weekly(d);
          const locked = weekly(d) || isGlobal(date);
          return (
            <Pressable
              key={date}
              disabled={locked || busy !== null || !q.data}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on, disabled: locked }}
              accessibilityLabel={`${d.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })}${locked ? ', stały dzień odpoczynku' : ''}`}
              onPress={() => toggle(date)}
              style={{
                width: 52,
                paddingVertical: spacing.sm,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: on ? colors.success : colors.surfaceAlt,
                opacity: busy === date ? 0.5 : locked ? 0.7 : 1,
              }}>
              <AppText variant="caption" style={{ color: on ? colors.primaryText : colors.textDim }}>
                {d.toLocaleDateString('pl-PL', { weekday: 'short' })}
              </AppText>
              <AppText variant="bodyBold" style={{ color: on ? colors.primaryText : colors.text }}>
                {d.getDate()}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {goal.recurrence ? (
        <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>{`Okres rozliczenia: ${PERIOD_LABEL[goal.recurrence.period]}`}</AppText>
      ) : null}
    </>
  );
}
