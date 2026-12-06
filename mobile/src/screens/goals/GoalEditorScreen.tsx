import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { GoalDto } from '../../shared';
import { useApiQuery } from '../../api/useApiQuery';
import { Screen } from '../../components/ui';
import { ErrorState, LoadingState } from '../../components/states';
import type { RootStackParamList } from '../../navigation/types';
import { GoalEditorForm } from './GoalEditorForm';

type Props = NativeStackScreenProps<RootStackParamList, 'GoalEditor'>;

export default function GoalEditorScreen({ route, navigation }: Props) {
  const goalId = route.params?.goalId;
  const q = useApiQuery<GoalDto>(goalId ? `/goals/${goalId}` : null);
  return (
    <Screen edges={[]}>
      {goalId && q.loading ? (
        <LoadingState />
      ) : goalId && !q.data ? (
        <ErrorState error={q.error} onRetry={() => q.reload()} />
      ) : (
        <GoalEditorForm
          initial={q.data}
          onSaved={goal => (goalId ? navigation.goBack() : navigation.replace('GoalDetail', { goalId: goal.id }))}
        />
      )}
    </Screen>
  );
}
