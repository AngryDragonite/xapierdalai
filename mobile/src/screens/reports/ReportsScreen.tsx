/**
 * Weekly reports list (spec §5.5, §17). Optional route param `{ groupId }` preselects the group filter.
 */
import React, { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NavigationProp, RouteProp } from '@react-navigation/native';
import { api } from '../../api/client';
import type { GroupDto, WeeklyReportDto } from '../../shared';
import { copy } from '../../features/copy';
import { formatDate, isCurrentPeriod } from '../../features/format';
import { useAsync } from '../../features/hooks';
import { ROUTES } from '../../features/routes';
import type { FeatureParamList } from '../../features/routes';
import { Badge, Card, EmptyState, ErrorBox, LoadingView, Segmented, colors, s } from '../../features/ui';
import type { BadgeTone } from '../../features/completeness';

export const STATUS_TONE: Record<WeeklyReportDto['status'], BadgeTone> = {
  PUBLISHED: 'ok',
  PENDING: 'muted',
  GENERATING: 'warn',
  FAILED: 'bad',
};

export default function ReportsScreen() {
  const route = useRoute<RouteProp<FeatureParamList, 'Reports'>>();
  const nav = useNavigation<NavigationProp<FeatureParamList>>();
  const [groupId, setGroupId] = useState<string>(route.params?.groupId ?? 'ALL');
  const groups = useAsync(() => api.get<GroupDto[]>('/groups'), []);
  const reports = useAsync(
    () => api.get<WeeklyReportDto[]>(`/reports${groupId !== 'ALL' ? `?groupId=${encodeURIComponent(groupId)}` : ''}`),
    [groupId],
  );

  const list = [...(reports.data ?? [])].sort((a, b) => b.periodStart.localeCompare(a.periodStart));

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={reports.refreshing} onRefresh={reports.refresh} />}>
        <Text style={s.h1}>{copy.reports.title}</Text>
        {groups.data && groups.data.length > 0 ? (
          <Segmented
            options={[{ key: 'ALL', label: copy.reports.all }, ...groups.data.map(g => ({ key: g.id, label: g.name }))]}
            value={groupId}
            onChange={setGroupId}
          />
        ) : null}

        {reports.loading && !reports.data ? <LoadingView /> : null}
        {reports.error && !reports.data ? <ErrorBox error={reports.error} onRetry={reports.reload} /> : null}
        {reports.data && list.length === 0 ? <EmptyState title={copy.reports.none} /> : null}

        {list.map(r => {
          const current = isCurrentPeriod(r.periodStart, r.periodEnd);
          return (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              onPress={() => nav.navigate(ROUTES.ReportDetail, { reportId: r.id })}>
              <Card style={current ? { borderWidth: 2, borderColor: colors.accent } : undefined}>
                <View style={s.between}>
                  <Text style={s.h3}>{r.groupName ?? copy.reports.individual}</Text>
                  {current ? <Badge label={copy.reports.current} tone="warn" /> : null}
                </View>
                <Text style={s.dim}>{copy.reports.period(formatDate(r.periodStart), formatDate(r.periodEnd))}</Text>
                <Badge label={r.status === 'PUBLISHED' ? copy.reports.status.PUBLISHED : r.status} tone={STATUS_TONE[r.status]} />
                {r.status !== 'PUBLISHED' ? <Text style={s.dim}>{copy.reports.status[r.status]}</Text> : null}
                {r.status === 'PUBLISHED' && r.intro ? (
                  <Text style={s.text} numberOfLines={2}>
                    {r.intro}
                  </Text>
                ) : null}
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
