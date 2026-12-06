import React, { useCallback, useState, useEffect } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Text } from '../../components/Text';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { GoalDto, GoalStatus } from '../../shared';
import { useApiQuery } from '../../api/useApiQuery';
import { AppText, Button, Screen, Segmented } from '../../components/ui';
import { EmptyState, ErrorState, LoadingState } from '../../components/states';
import { useSession } from '../../state/session';
import { colors, spacing } from '../../theme';
import { GoalCard } from './GoalCard';
import { STATUS_LABEL } from './goalMeta';

const TABS: GoalStatus[] = ['ACTIVE', 'COMPLETED', 'SUSPENDED', 'ARCHIVED'];

export default function GoalsScreen() {
  const navigation = useNavigation();
  const { syncVersion } = useSession();
  const [status, setStatus] = useState<GoalStatus>('ACTIVE');
  const q = useApiQuery<GoalDto[]>(`/goals?status=${status}`);
  const { reload } = q;

  useFocusEffect(
    useCallback(() => {
      reload({ silent: true });
    }, [reload]),
  );
  // queued offline ops were synced → refresh
  useEffect(() => {
    if (syncVersion) reload({ silent: true });
  }, [syncVersion, reload]);

  return (
    <Screen scroll={false} contentStyle={{ paddingBottom: 0 }}>
      <AppText variant="h1" accessibilityRole="header" style={{ marginBottom: spacing.md }}>
        Cele
      </AppText>
      <Segmented options={TABS.map(s => ({ value: s, label: STATUS_LABEL[s] }))} value={status} onChange={setStatus} />
      {q.loading ? (
        <LoadingState />
      ) : !q.data ? (
        <ErrorState error={q.error} onRetry={() => reload()} />
      ) : (
        <FlatList
          data={q.data}
          keyExtractor={g => g.id}
          refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={() => reload()} tintColor={colors.primary} />}
          renderItem={({ item }) => <GoalCard goal={item} onPress={() => navigation.navigate('GoalDetail', { goalId: item.id })} />}
          ListHeaderComponent={q.error ? <ErrorState error={q.error} compact onRetry={() => reload()} /> : undefined}
          ListEmptyComponent={
            status === 'ACTIVE' ? (
              <EmptyState kind="emptyGoals" action={<Button title="Dodaj pierwszy cel" onPress={() => navigation.navigate('GoalEditor', {})} />} />
            ) : (
              <EmptyState />
            )
          }
          contentContainerStyle={{ paddingBottom: 120 }}
        />
      )}
      <Fab onPress={() => navigation.navigate('GoalEditor', {})} />
    </Screen>
  );
}

export function Fab({ onPress, label = 'Dodaj cel' }: { onPress: () => void; label?: string }) {
  return (
    <View style={{ position: 'absolute', right: spacing.lg, bottom: spacing.lg }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => ({
          width: 62,
          height: 62,
          borderRadius: 31,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          elevation: 6,
          opacity: pressed ? 0.85 : 1,
        })}>
        <Text style={{ fontSize: 32, color: colors.primaryText, fontWeight: '900', marginTop: -2 }}>+</Text>
      </Pressable>
    </View>
  );
}
