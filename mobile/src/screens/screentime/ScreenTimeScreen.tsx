/**
 * Screen Time (spec §5.3, §10, §19.3).
 * Default export imported by mobile-core navigation.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, RefreshControl, ScrollView, Switch, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppIcon } from '../../components/AppIcon';
import { Text } from '../../components/Text';
import { api } from '../../api/client';
import { useSession } from '../../state/session';
import type { MonitoredAppDto, ScreenTimeSummaryDto } from '../../shared';
import {
  isScreenTimeSupported,
  isUsageAccessGranted,
  localDateString,
  onScreenTimeSynced,
  openUsageAccessSettings,
  requestScreenTimeSync,
  syncScreenTimeDetailed,
} from '../../native/screenTime';
import { useFocusEffect } from '@react-navigation/native';
import { copy } from '../../features/copy';
import { completenessInfo } from '../../features/completeness';
import { formatDate, formatDuration, percentChange } from '../../features/format';
import { useAsync, useBusy } from '../../features/hooks';
import { confirmAndReport, showError } from '../../features/moderation';
import { aggregateApps, parseLimit } from '../../features/screenTimeModel';
import { Badge, Bar, Btn, Card, EmptyState, ErrorBox, LoadingView, Segmented, colors, s } from '../../features/ui';

type Range = 'DAY' | 'WEEK' | 'MONTH';

export default function ScreenTimeScreen() {
  const { me } = useSession();
  const [range, setRange] = useState<Range>('DAY');
  const [granted, setGranted] = useState<boolean | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<unknown>(null);
  const [editing, setEditing] = useState(false);
  const { busy, runBusy } = useBusy();
  const supported = isScreenTimeSupported();

  const summary = useAsync(
    () => api.get<ScreenTimeSummaryDto>(`/screen-time/summary?range=${range}&date=${localDateString(new Date())}`),
    [range],
  );

  // automatic sync: on entering the tab (throttled) + refresh the view after any sync (auto, periodic, manual)
  const consent = me?.settings.trackingConsent;
  useFocusEffect(
    useCallback(() => {
      requestScreenTimeSync(() => consent);
    }, [consent]),
  );
  const reloadSummary = useRef(summary.reload);
  reloadSummary.current = summary.reload;
  useEffect(() => onScreenTimeSynced(() => void reloadSummary.current()), []);

  const checkPermission = useCallback(() => {
    isUsageAccessGranted().then(setGranted);
  }, []);

  useEffect(() => {
    checkPermission();
    // re-check after the user comes back from system settings
    const sub = AppState.addEventListener('change', st => {
      if (st === 'active') checkPermission();
    });
    return () => sub.remove();
  }, [checkPermission]);

  const sync = useCallback(
    () =>
      runBusy('sync', async () => {
        setSyncError(null);
        try {
          const r = await syncScreenTimeDetailed({ trackingConsent: me?.settings.trackingConsent });
          setSyncMsg(
            r.skipped === 'NO_CONSENT'
              ? copy.screenTime.syncNoConsent
              : r.skipped === 'UNSUPPORTED'
                ? copy.screenTime.syncUnsupported
                : copy.screenTime.syncDone(r.uploaded.length),
          );
          setGranted(r.skipped ? granted : r.permissionGranted);
        } catch (e) {
          setSyncError(e);
        }
        await summary.reload();
      }),
    [runBusy, me?.settings.trackingConsent, granted, summary],
  );

  const onRefresh = () => {
    if (supported) sync();
    else summary.refresh();
  };

  const data = summary.data;
  const info = completenessInfo(data?.completeness);
  const apps = data ? aggregateApps(data) : [];
  const maxApp = apps.reduce((m, a) => Math.max(m, a.foregroundMs), 0);
  const change = data ? percentChange(data.totalMs, data.previousTotalMs) : null;

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        refreshControl={<RefreshControl refreshing={!!busy.sync || summary.refreshing} onRefresh={onRefresh} />}>
        <Text style={s.h1}>{copy.screenTime.title}</Text>
        <Segmented
          options={(['DAY', 'WEEK', 'MONTH'] as Range[]).map(k => ({ key: k, label: copy.screenTime.ranges[k] }))}
          value={range}
          onChange={setRange}
        />

        {supported && granted === false ? (
          <Card style={{ borderWidth: 1, borderColor: colors.warn }}>
            <Text style={s.h3}>{copy.screenTime.permissionTitle}</Text>
            <Text style={s.dim}>{copy.screenTime.permissionBody}</Text>
            <View style={s.row}>
              <Btn title={copy.screenTime.permissionCta} onPress={() => openUsageAccessSettings().catch(showError)} />
              <Btn title={copy.screenTime.permissionRecheck} kind="secondary" onPress={checkPermission} />
            </View>
          </Card>
        ) : null}
        {!supported ? <Text style={s.dim}>{copy.screenTime.syncUnsupported}</Text> : null}

        {supported ? (
          <View style={s.between}>
            <Text style={[s.dim, { flex: 1 }]}>{busy.sync ? copy.screenTime.syncing : syncMsg ?? ''}</Text>
            <Btn title={copy.screenTime.sync} kind="secondary" small busy={!!busy.sync} onPress={sync} />
          </View>
        ) : null}
        {syncError ? <ErrorBox error={syncError} onRetry={sync} /> : null}

        {summary.loading && !data ? <LoadingView /> : null}
        {summary.error && !data ? <ErrorBox error={summary.error} onRetry={summary.reload} /> : null}

        {data ? (
          <>
            <Card>
              <View style={s.between}>
                <Text style={s.dim}>
                  {copy.screenTime.total} · {formatDate(data.from)}
                  {data.from !== data.to ? ` – ${formatDate(data.to)}` : ''}
                </Text>
                <Badge testID="completeness-badge" label={info.label} tone={info.tone} />
              </View>
              <Text style={[s.h1, { fontSize: 32 }]}>{info.hasData ? formatDuration(data.totalMs) : '—'}</Text>
              <Text style={s.dim}>{info.explain}</Text>
              {info.hasData && data.totalMs === 0 ? <Text style={s.dim}>{copy.screenTime.zeroIsData}</Text> : null}
              {info.hasData ? (
                <Text style={s.text}>
                  {change == null
                    ? copy.screenTime.noPrevious
                    : change < 0
                      ? copy.screenTime.better(-change)
                      : change > 0
                        ? copy.screenTime.worse(change)
                        : copy.screenTime.same}
                  {data.previousTotalMs != null ? ` (${copy.screenTime.previous}: ${formatDuration(data.previousTotalMs)})` : ''}
                </Text>
              ) : null}
            </Card>

            {range !== 'DAY' && data.days.length > 0 ? <DaysStrip summary={data} /> : null}

            {data.exceededLimits.length > 0 ? (
              <Card style={{ borderWidth: 1, borderColor: colors.bad }}>
                <Text style={s.h3}>{copy.screenTime.exceeded}</Text>
                {data.exceededLimits.map(l => (
                  <Text key={l.packageName} style={s.text}>
                    {l.label}: {copy.screenTime.limit(l.usedMinutes, l.limitMinutes)}
                  </Text>
                ))}
              </Card>
            ) : null}

            <Card>
              <View style={s.between}>
                <Text style={s.h3}>{copy.screenTime.perApp}</Text>
                <Btn title={copy.screenTime.editLimits} kind="ghost" small onPress={() => setEditing(e => !e)} />
              </View>
              {apps.length === 0 ? <EmptyState title={info.hasData ? copy.screenTime.noApps : info.explain} /> : null}
              {apps.map(a => {
                const usedMin = Math.round(a.foregroundMs / 60000);
                const over = range === 'DAY' && a.limitMinutes != null && usedMin > a.limitMinutes;
                return (
                  <View key={a.packageName} style={{ gap: 4, paddingVertical: 4 }}>
                    <View style={s.between}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <AppIcon packageName={a.packageName} label={a.label} size={22} />
                        <Text style={s.text}>{a.label}</Text>
                      </View>
                      <Text style={s.text}>{formatDuration(a.foregroundMs)}</Text>
                    </View>
                    <Bar value={maxApp > 0 ? a.foregroundMs / maxApp : 0} overflow={over} />
                    <Text style={s.dim}>
                      {a.launches != null ? copy.screenTime.launches(a.launches) : copy.screenTime.launchesUnknown}
                      {' · '}
                      {a.limitMinutes == null
                        ? copy.screenTime.noLimit
                        : range === 'DAY'
                          ? copy.screenTime.limit(usedMin, a.limitMinutes)
                          : `limit ${a.limitMinutes} min/${copy.screenTime.day}`}
                    </Text>
                  </View>
                );
              })}
            </Card>

            {editing ? <LimitsEditor onSaved={() => summary.reload()} /> : null}

            {data.aiComment ? (
              <Card>
                <Text style={s.h3}>{copy.screenTime.aiComment}</Text>
                <Text style={s.text}>{data.aiComment.content}</Text>
                <Btn
                  title={copy.common.report}
                  kind="ghost"
                  small
                  onPress={() => confirmAndReport('AI_MESSAGE', data.aiComment!.id)}
                />
              </Card>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function DaysStrip({ summary }: { summary: ScreenTimeSummaryDto }) {
  const max = summary.days.reduce((m, d) => Math.max(m, d.totalMs), 0);
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 90, gap: 2 }}>
        {summary.days.map(d => {
          const ci = completenessInfo(d.completeness);
          const h = ci.hasData && max > 0 ? Math.max(2, (d.totalMs / max) * 80) : 80;
          return (
            <View
              key={d.date}
              accessibilityLabel={`${d.date}: ${ci.hasData ? formatDuration(d.totalMs) : ci.label}`}
              style={{
                flex: 1,
                height: h,
                borderRadius: 3,
                // missing/no-permission days are drawn as hatched-looking outlines, never as 0
                backgroundColor: ci.hasData ? (ci.tone === 'warn' ? colors.warn : colors.accent) : 'transparent',
                borderWidth: ci.hasData ? 0 : 1,
                borderStyle: 'dashed',
                borderColor: colors.muted,
              }}
            />
          );
        })}
      </View>
      <Text style={s.dim}>Przerywane słupki = brak danych lub uprawnień (nie 0 min). Żółte = dane częściowe.</Text>
    </Card>
  );
}

function LimitsEditor({ onSaved }: { onSaved: () => void }) {
  const apps = useAsync(() => api.get<MonitoredAppDto[]>('/screen-time/apps'), []);
  const [draft, setDraft] = useState<Record<string, { limit: string; distraction: boolean }>>({});
  const [error, setError] = useState<string | null>(null);
  const { busy, runBusy } = useBusy();

  useEffect(() => {
    if (!apps.data) return;
    const d: Record<string, { limit: string; distraction: boolean }> = {};
    for (const a of apps.data) d[a.packageName] = { limit: a.dailyLimitMinutes == null ? '' : String(a.dailyLimitMinutes), distraction: a.countsAsDistraction };
    setDraft(d);
  }, [apps.data]);

  if (apps.loading && !apps.data) return <LoadingView />;
  if (apps.error && !apps.data) return <ErrorBox error={apps.error} onRetry={apps.reload} />;
  const list = apps.data ?? [];

  const save = () =>
    runBusy('save', async () => {
      const body: MonitoredAppDto[] = [];
      for (const a of list) {
        const d = draft[a.packageName];
        const limit = parseLimit(d?.limit ?? '');
        if (limit === undefined) {
          setError(`${a.label}: ${copy.screenTime.invalidLimit}`);
          return;
        }
        body.push({ ...a, dailyLimitMinutes: limit, countsAsDistraction: d?.distraction ?? a.countsAsDistraction });
      }
      setError(null);
      try {
        const saved = await api.put<MonitoredAppDto[]>('/screen-time/apps', body);
        apps.setData(saved);
        onSaved();
        setError(copy.screenTime.limitsSaved);
      } catch (e) {
        showError(e);
      }
    });

  return (
    <Card>
      <Text style={s.h3}>{copy.screenTime.editLimits}</Text>
      <Text style={s.dim}>{copy.screenTime.distractionHint}</Text>
      {list.length === 0 ? <EmptyState title={copy.screenTime.noApps} /> : null}
      {list.map(a => {
        const d = draft[a.packageName] ?? { limit: '', distraction: a.countsAsDistraction };
        return (
          <View key={a.packageName} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
            <Text style={s.text}>{a.label}</Text>
            <View style={s.row}>
              <TextInput
                style={s.input}
                keyboardType="number-pad"
                placeholder={copy.screenTime.limitLabel}
                placeholderTextColor={colors.muted}
                value={d.limit}
                accessibilityLabel={`${a.label}: ${copy.screenTime.limitLabel}`}
                onChangeText={t => setDraft(x => ({ ...x, [a.packageName]: { ...d, limit: t } }))}
              />
            </View>
            <View style={s.between}>
              <Text style={s.dim}>{copy.screenTime.distraction}</Text>
              <Switch
                value={d.distraction}
                accessibilityLabel={`${a.label}: ${copy.screenTime.distraction}`}
                onValueChange={v => setDraft(x => ({ ...x, [a.packageName]: { ...d, distraction: v } }))}
              />
            </View>
          </View>
        );
      })}
      {error ? <Text style={s.dim}>{error}</Text> : null}
      {list.length > 0 ? <Btn title={copy.common.save} busy={!!busy.save} onPress={save} /> : null}
    </Card>
  );
}
