/**
 * Weekly report detail (spec §5.5, §17, §18). Route param `{ reportId }`.
 * Share: only the caller's own fragment (GET /reports/:id/my-fragment) is rendered off-screen and captured.
 */
import React, { useRef, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { Text } from '../../components/Text';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { captureRef } from 'react-native-view-shot';
import Share from 'react-native-share';
import { api } from '../../api/client';
import { useSession } from '../../state/session';
import type { WeeklyReportDto } from '../../shared';
import { PROVISIONAL_REPORT_REACTION_EMOJIS } from '../../features/config';
import { copy } from '../../features/copy';
import { formatDate } from '../../features/format';
import FragmentCard from '../../features/FragmentCard';
import { useAsync, useBusy } from '../../features/hooks';
import { confirmAndReport, showError } from '../../features/moderation';
import type { FeatureParamList } from '../../features/routes';
import { fetchMyFragment, toFileUrl } from '../../features/shareFragment';
import type { FragmentCardData } from '../../features/shareFragment';
import { Badge, Btn, Card, ErrorBox, LoadingView, colors, s } from '../../features/ui';
import { STATUS_TONE } from './ReportsScreen';

const nextFrame = () => new Promise<void>(r => requestAnimationFrame(() => setTimeout(r, 50)));

export function toggleReportReaction(r: WeeklyReportDto, emoji: string): WeeklyReportDto {
  const ex = r.reactions.find(x => x.emoji === emoji);
  const reactions = ex
    ? r.reactions.map(x => (x.emoji === emoji ? { ...x, mine: !x.mine, count: Math.max(0, x.count + (x.mine ? -1 : 1)) } : x))
    : [...r.reactions, { emoji, count: 1, mine: true }];
  return { ...r, reactions };
}

export default function ReportDetailScreen() {
  const route = useRoute<RouteProp<FeatureParamList, 'ReportDetail'>>();
  const reportId = route.params?.reportId;
  const { me } = useSession();
  const report = useAsync(() => api.get<WeeklyReportDto>(`/reports/${reportId}`), [reportId]);
  const [card, setCard] = useState<FragmentCardData | null>(null);
  const [shareInfo, setShareInfo] = useState<string | null>(null);
  const cardRef = useRef<React.ComponentRef<typeof View>>(null);
  const { busy, runBusy } = useBusy();
  const r = report.data;

  const react = async (emoji: string) => {
    if (!r) return;
    const before = r;
    report.setData(toggleReportReaction(r, emoji));
    try {
      await api.post(`/reports/${r.id}/reactions`, { emoji });
    } catch (e) {
      report.setData(before);
      showError(e);
    }
  };

  const shareMine = () =>
    runBusy('share', async () => {
      if (!r) return;
      setShareInfo(null);
      try {
        const data = await fetchMyFragment(r.id, copy.reports.period(formatDate(r.periodStart), formatDate(r.periodEnd)));
        if (!data) {
          setShareInfo(copy.reports.noFragment);
          return;
        }
        setCard(data);
        await nextFrame(); // let the off-screen card render & lay out
        if (!cardRef.current) throw new Error('Share card not mounted');
        const uri = await captureRef(cardRef, { format: 'png', quality: 1, result: 'tmpfile' });
        await Share.open({ url: toFileUrl(uri), type: 'image/png', title: copy.reports.shareTitle, failOnCancel: false });
      } catch (e) {
        showError(e);
      } finally {
        setCard(null);
      }
    });

  const emojis = r ? Array.from(new Set([...PROVISIONAL_REPORT_REACTION_EMOJIS, ...r.reactions.map(x => x.emoji)])) : [];
  const nameOf = (userId: string | null) => {
    if (!r || !userId) return null;
    return r.titles.find(t => t.user.id === userId)?.user.username ?? null;
  };

  return (
    <View style={s.screen}>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={report.refreshing} onRefresh={report.refresh} />}>
        {report.loading && !r ? <LoadingView /> : null}
        {report.error && !r ? <ErrorBox error={report.error} onRetry={report.reload} /> : null}
        {r ? (
          <>
            <Text style={s.h1}>{r.groupName ?? copy.reports.individual}</Text>
            <Text style={s.dim}>{copy.reports.period(formatDate(r.periodStart), formatDate(r.periodEnd))}</Text>
            {r.status !== 'PUBLISHED' ? (
              <Card style={{ borderWidth: 1, borderColor: colors.warn }}>
                <Badge label={r.status} tone={STATUS_TONE[r.status]} />
                <Text style={s.text}>{copy.reports.status[r.status]}</Text>
                <Btn title={copy.common.retry} kind="secondary" small onPress={report.reload} />
              </Card>
            ) : (
              <>
                {r.intro ? (
                  <Card>
                    <Text style={s.text}>{r.intro}</Text>
                  </Card>
                ) : null}
                {r.sections.map((sec, i) => (
                  <Card
                    key={`${sec.userId ?? 'group'}-${i}`}
                    style={sec.userId && sec.userId === me?.profile.id ? { borderWidth: 1, borderColor: colors.accent } : undefined}>
                    <Text style={s.h3}>{sec.heading}</Text>
                    {nameOf(sec.userId) && nameOf(sec.userId) !== sec.heading ? <Text style={s.dim}>{nameOf(sec.userId)}</Text> : null}
                    <Text style={s.text}>{sec.body}</Text>
                  </Card>
                ))}
                {r.titles.length > 0 ? (
                  <Card>
                    <Text style={s.h3}>{copy.reports.titles}</Text>
                    {r.titles.map(t => (
                      <View key={`${t.user.id}-${t.code}`} style={s.between}>
                        <Text style={s.text}>{t.user.username}</Text>
                        <Badge label={t.label} tone="warn" />
                      </View>
                    ))}
                    <Text style={s.dim}>{copy.reports.titlesNote}</Text>
                  </Card>
                ) : null}
                {r.summary ? (
                  <Card>
                    <Text style={s.h3}>{copy.reports.summary}</Text>
                    <Text style={s.text}>{r.summary}</Text>
                  </Card>
                ) : null}

                <Card>
                  <Text style={s.h3}>{copy.reports.reactions}</Text>
                  <View style={[s.row, { flexWrap: 'wrap' }]}>
                    {emojis.map(e => {
                      const x = r.reactions.find(y => y.emoji === e);
                      return (
                        <Btn
                          key={e}
                          small
                          kind={x?.mine ? 'primary' : 'secondary'}
                          title={`${e}${x?.count ? ` ${x.count}` : ''}`}
                          accessibilityLabel={`Reakcja ${e}${x?.mine ? ' (zaznaczona)' : ''}`}
                          onPress={() => react(e)}
                        />
                      );
                    })}
                  </View>
                </Card>

                <Btn title={copy.reports.shareMine} busy={!!busy.share} onPress={shareMine} />
                {shareInfo ? <Text style={s.dim}>{shareInfo}</Text> : null}
                <Btn title={copy.common.report} kind="ghost" small onPress={() => confirmAndReport('WEEKLY_REPORT', r.id)} />
              </>
            )}
          </>
        ) : null}
      </ScrollView>
      {/* Off-screen render target for view-shot; contains ONLY the own fragment. */}
      {card ? (
        <View style={{ position: 'absolute', left: -10000, top: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <FragmentCard ref={cardRef} data={card} />
        </View>
      ) : null}
    </View>
  );
}
