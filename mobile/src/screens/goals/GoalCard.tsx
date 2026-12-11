import React from 'react';
import { Pressable, View } from 'react-native';
import type { GoalDto } from '../../shared';
import { AppText, IconLabel, ProgressBar } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { colors, radii, spacing } from '../../theme';
import { GOAL_TYPE_INFO, PERIOD_LABEL, formatDate } from './goalMeta';

export function goalSubtitle(g: GoalDto): string {
  const parts: string[] = [GOAL_TYPE_INFO[g.type].label];
  if (g.recurrence) parts.push(g.type === 'RECURRING' ? `${g.recurrence.timesPerPeriod}× / ${PERIOD_LABEL[g.recurrence.period]}` : `na ${PERIOD_LABEL[g.recurrence.period]}`);
  if (g.targetValue != null) parts.push(`${g.type === 'SCREEN_TIME_LIMIT' ? 'max ' : ''}${g.targetValue} ${g.unit === 'minutes' ? 'min' : g.unit ?? ''}`.trim());
  if (g.deadline) parts.push(`do ${formatDate(g.deadline)}`);
  return parts.join(' · ');
}

export function GoalCard({ goal, onPress }: { goal: GoalDto; onPress: () => void }) {
  const pct = Math.round(goal.progress * 100);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${goal.title}, ${pct} procent, ${goalSubtitle(goal)}`}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: colors.surface,
        borderRadius: radii.lg,
        padding: spacing.lg,
        marginBottom: spacing.md,
        borderWidth: 1,
        borderColor: colors.border,
        opacity: pressed ? 0.85 : 1,
      })}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm }}>
        <Icon name={GOAL_TYPE_INFO[goal.type].icon} size={24} color={colors.primary} style={{ marginRight: spacing.sm }} />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyBold" numberOfLines={2}>
            {goal.title}
          </AppText>
          <AppText variant="caption" dim numberOfLines={1}>
            {goalSubtitle(goal)}
          </AppText>
        </View>
        <AppText variant="h2">{pct}%</AppText>
      </View>
      <ProgressBar value={goal.progress} />
      {goal.streak.current > 0 ? (
        <IconLabel icon="flame" variant="caption" dim size={14} style={{ marginTop: spacing.xs }}>{`seria ${goal.streak.current} (rekord ${goal.streak.longest})`}</IconLabel>
      ) : null}
    </Pressable>
  );
}
