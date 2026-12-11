/**
 * Group detail (spec §15, §16). Route param `{ groupId }`.
 * Privacy filtering is done by the backend; this screen only renders what it gets and never infers
 * hidden details (INCOMPLETE_DATA / NOT_SHARED are shown as statuses, without numbers).
 */
import React, { useState } from 'react';
import { RefreshControl, ScrollView, Switch, View } from 'react-native';
import { Text } from '../../components/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NavigationProp, RouteProp } from '@react-navigation/native';
import { api } from '../../api/client';
import { useSession } from '../../state/session';
import type { DataCompleteness, GroupDto, RankingDto, RankingType } from '../../shared';
import { copy } from '../../features/copy';
import { completenessInfo } from '../../features/completeness';
import { PROVISIONAL_DEFAULT_RANKING } from '../../features/config';
import { formatDate, formatDuration } from '../../features/format';
import { useAsync, useBusy } from '../../features/hooks';
import { confirmAndReport, showError } from '../../features/moderation';
import { ROUTES } from '../../features/routes';
import type { FeatureParamList } from '../../features/routes';
import TauntModal from '../../features/TauntModal';
import type { TauntTarget } from '../../features/TauntModal';
import { Badge, Bar, Btn, Card, EmptyState, ErrorBox, LoadingView, Segmented, colors, s } from '../../features/ui';
import { shareGroupInvite } from './SocialScreen';
import { appAlert } from '../../components/Dialog';

const RANKING_TYPES: RankingType[] = ['COMPLETION', 'XP', 'STREAK', 'SCREEN_TIME', 'IMPROVEMENT'];

/** Response shapes of member drill-down endpoints are not fixed in docs/API.md → parsed defensively. */
type SharedGoal = { id?: string; title?: string | null; progress?: number | null; visibility?: string };
type SharedScreenTime = {
  visibility?: string;
  totalMs?: number | null;
  completeness?: DataCompleteness;
  apps?: { packageName: string; label?: string; foregroundMs: number }[];
} | null;

export default function GroupDetailScreen() {
  const route = useRoute<RouteProp<FeatureParamList, 'GroupDetail'>>();
  const nav = useNavigation<NavigationProp<FeatureParamList>>();
  const groupId = route.params?.groupId;
  const { me } = useSession();
  const group = useAsync(() => api.get<GroupDto>(`/groups/${groupId}`), [groupId]);
  const [rankingType, setRankingType] = useState<RankingType>(PROVISIONAL_DEFAULT_RANKING);
  const ranking = useAsync(() => api.get<RankingDto>(`/groups/${groupId}/rankings?type=${rankingType}`), [groupId, rankingType]);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [tauntTarget, setTauntTarget] = useState<TauntTarget | null>(null);
  const { busy, runBusy } = useBusy();

  const g = group.data;

  const toggleMute = (muted: boolean) =>
    runBusy('mute', async () => {
      try {
        const updated = await api.patch<GroupDto>(`/groups/${groupId}/membership`, { muted });
        group.setData(updated);
      } catch (e) {
        showError(e);
      }
    });

  const leave = () => {
    if (!g) return;
    appAlert(copy.group.leave, copy.group.confirmLeave(g.name), [
      { text: copy.common.cancel, style: 'cancel' },
      {
        text: copy.group.leave,
        style: 'destructive',
        onPress: () =>
          runBusy('leave', async () => {
            try {
              await api.post(`/groups/${groupId}/leave`);
              appAlert(copy.group.leave, copy.group.left);
              if (nav.canGoBack()) nav.goBack();
              else nav.navigate(ROUTES.Social, { section: 'groups' });
            } catch (e) {
              showError(e);
            }
          }),
      },
    ]);
  };

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={s.content}
      refreshControl={
        <RefreshControl
          refreshing={group.refreshing}
          onRefresh={() => {
            group.refresh();
            ranking.reload();
          }}
        />
      }>
      {group.loading && !g ? <LoadingView /> : null}
      {group.error && !g ? <ErrorBox error={group.error} onRetry={group.reload} /> : null}
      {g ? (
        <>
          <Text style={s.h1}>{g.name}</Text>
          <View style={[s.row, { flexWrap: 'wrap' }]}>
            <Text style={s.dim}>kod: {g.inviteCode}</Text>
            <Btn title={copy.social.shareInvite} kind="secondary" small onPress={() => shareGroupInvite(g)} />
          </View>

          <Card>
            <Text style={s.h3}>{copy.group.rankings}</Text>
            <Segmented
              options={RANKING_TYPES.map(t => ({ key: t, label: copy.group.rankingTypes[t] }))}
              value={rankingType}
              onChange={setRankingType}
            />
            {ranking.loading && !ranking.data ? <LoadingView /> : null}
            {ranking.error ? <ErrorBox error={ranking.error} onRetry={ranking.reload} /> : null}
            {ranking.data ? (
              <>
                <Text style={s.dim}>
                  {formatDate(ranking.data.periodStart)} – {formatDate(ranking.data.periodEnd)}
                </Text>
                {ranking.data.entries.length === 0 ? <EmptyState title={copy.group.noEntries} /> : null}
                {ranking.data.entries.map(e => (
                  <View key={e.user.id} style={s.between}>
                    <Text style={[s.text, { width: 28 }]}>{e.position != null ? `${e.position}.` : '–'}</Text>
                    <Text style={[s.text, { flex: 1 }]}>
                      {e.user.username}
                      {e.user.id === me?.profile.id ? ` ${copy.group.you}` : ''}
                    </Text>
                    {e.status === 'RANKED' ? (
                      <Text style={s.text}>{formatScore(rankingType, e.score)}</Text>
                    ) : (
                      <Badge
                        testID={`ranking-status-${e.user.id}`}
                        label={e.status === 'INCOMPLETE_DATA' ? copy.group.incomplete : copy.group.notShared}
                        tone={e.status === 'INCOMPLETE_DATA' ? 'warn' : 'muted'}
                      />
                    )}
                  </View>
                ))}
              </>
            ) : null}
          </Card>

          <Card>
            <Text style={s.h3}>
              {copy.group.members} ({g.members.length})
            </Text>
            {g.members.map(m => {
              const isMe = m.id === me?.profile.id;
              return (
                <View key={m.id} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
                  <View style={s.between}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={s.text}>
                        {m.username} {isMe ? copy.group.you : ''}
                        <Text style={s.dim}>
                          {' '}
                          · poz. {m.level} · {m.rank}
                          {m.role === 'OWNER' ? ` · ${copy.group.owner}` : ''}
                        </Text>
                      </Text>
                      <View style={s.row}>
                        {m.weeklyTitle ? <Badge label={m.weeklyTitle} tone="warn" /> : null}
                        <Badge label={m.roastOptIn ? copy.group.roastOptIn : copy.group.roastOptOut} tone={m.roastOptIn ? 'ok' : 'muted'} />
                      </View>
                    </View>
                    <Btn title={expanded === m.id ? '▲' : '▼'} small kind="ghost" accessibilityLabel={`Szczegóły ${m.username}`} onPress={() => setExpanded(x => (x === m.id ? null : m.id))} />
                  </View>
                  {expanded === m.id ? <MemberDrillDown groupId={g.id} userId={m.id} /> : null}
                  {!isMe ? (
                    <View style={[s.row, { flexWrap: 'wrap' }]}>
                      <Btn title={copy.social.sendTaunt} small onPress={() => setTauntTarget({ user: m, groupId: g.id })} />
                      <Btn title={copy.group.reportUser} kind="ghost" small onPress={() => confirmAndReport('USER', m.id)} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </Card>

          <Card>
            <View style={s.between}>
              <Text style={s.text}>{copy.group.mute}</Text>
              <Switch value={g.muted} disabled={!!busy.mute} onValueChange={toggleMute} accessibilityLabel={copy.group.mute} />
            </View>
            <View style={s.row}>
              <Btn title={copy.reports.title} kind="secondary" small onPress={() => nav.navigate(ROUTES.Reports, { groupId: g.id })} />
              <Btn title={copy.group.leave} kind="danger" small busy={!!busy.leave} onPress={leave} />
            </View>
          </Card>
        </>
      ) : null}
      <TauntModal target={tauntTarget} onClose={() => setTauntTarget(null)} />
    </ScrollView>
  );
}

function formatScore(type: RankingType, score: number | null): string {
  if (score == null) return '–';
  switch (type) {
    case 'COMPLETION':
      return `${Math.round(score <= 1 ? score * 100 : score)}%`;
    case 'SCREEN_TIME':
      return formatDuration(score);
    case 'IMPROVEMENT':
      return `${score > 0 ? '+' : ''}${Math.round(score)}%`;
    case 'STREAK':
      return `${score} dni`;
    default:
      return String(score);
  }
}

function MemberDrillDown({ groupId, userId }: { groupId: string; userId: string }) {
  const goals = useAsync(() => api.get<SharedGoal[] | { goals: SharedGoal[] }>(`/groups/${groupId}/members/${userId}/goals`), [groupId, userId]);
  const st = useAsync(() => api.get<SharedScreenTime>(`/groups/${groupId}/members/${userId}/screen-time`), [groupId, userId]);
  const goalList: SharedGoal[] = Array.isArray(goals.data) ? goals.data : goals.data?.goals ?? [];
  const stData = st.data;
  const stInfo = completenessInfo(stData?.completeness);

  return (
    <View style={{ gap: 6, paddingLeft: 8 }}>
      <Text style={s.h3}>{copy.group.sharedGoals}</Text>
      {goals.loading && !goals.data ? <LoadingView /> : null}
      {goals.error ? <ErrorBox error={goals.error} onRetry={goals.reload} /> : null}
      {goals.data && goalList.length === 0 ? <Text style={s.dim}>{copy.group.nothingShared}</Text> : null}
      {goalList.map((goal, i) => (
        <View key={goal.id ?? String(i)} style={{ gap: 2 }}>
          <Text style={s.text}>{goal.title ?? 'Cel (nazwa ukryta)'}</Text>
          {goal.progress != null ? <Bar value={goal.progress} color={colors.ok} /> : null}
        </View>
      ))}

      <Text style={s.h3}>{copy.group.sharedScreenTime}</Text>
      {st.loading && !st.data ? <LoadingView /> : null}
      {st.error ? <ErrorBox error={st.error} onRetry={st.reload} /> : null}
      {!st.loading && !st.error && (!stData || stData.visibility === 'PRIVATE') ? <Text style={s.dim}>{copy.group.nothingShared}</Text> : null}
      {stData && stData.visibility !== 'PRIVATE' ? (
        <>
          <Badge label={stInfo.label} tone={stInfo.tone} />
          {stInfo.hasData && stData.totalMs != null ? <Text style={s.text}>{formatDuration(stData.totalMs)}</Text> : null}
          {(stData.apps ?? []).map(a => (
            <Text key={a.packageName} style={s.dim}>
              {a.label ?? a.packageName}: {formatDuration(a.foregroundMs)}
            </Text>
          ))}
        </>
      ) : null}
    </View>
  );
}
