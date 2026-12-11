import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { SUGGESTED_MONITORED_APPS, type MonitoredAppDto } from '../../shared';
import { api } from '../../api/client';
import { listLaunchableApps } from '../../state/screenTime';
import { PROVISIONAL_DEFAULT_COUNTS_AS_DISTRACTION } from '../../state/provisional';
import { AppText, Button, Field } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { colors, radii, spacing } from '../../theme';
import { Icon } from '../../components/Icon';
import { AppIcon } from '../../components/AppIcon';

/** Pick monitored apps (spec §10): launchable apps + suggested list; per app "counts as distraction". */
export function MonitoredAppsEditor({ onSaved, saveLabel = 'Zapisz' }: { onSaved: (apps: MonitoredAppDto[]) => void; saveLabel?: string }) {
  const [candidates, setCandidates] = useState<{ packageName: string; label: string }[] | null>(null);
  const [selected, setSelected] = useState<Record<string, MonitoredAppDto>>({});
  const [filter, setFilter] = useState('');
  const [loadError, setLoadError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const load = async () => {
    setLoadError(null);
    const [installed, current] = await Promise.all([
      listLaunchableApps(),
      api.get<MonitoredAppDto[]>('/screen-time/apps').catch(e => {
        setLoadError(e);
        return [] as MonitoredAppDto[];
      }),
    ]);
    const installedSet = new Set(installed.map(a => a.packageName));
    // suggested first (only if installed – or all suggested when the installed list is unavailable)
    const suggested = SUGGESTED_MONITORED_APPS.filter(a => installed.length === 0 || installedSet.has(a.packageName));
    const rest = installed.filter(a => !SUGGESTED_MONITORED_APPS.some(s => s.packageName === a.packageName)).sort((a, b) => a.label.localeCompare(b.label));
    const extra = current.filter(c => !suggested.concat(rest).some(a => a.packageName === c.packageName));
    setCandidates([...suggested, ...extra.map(c => ({ packageName: c.packageName, label: c.label })), ...rest]);
    setSelected(Object.fromEntries(current.map(c => [c.packageName, c])));
  };

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(
    () => (candidates ?? []).filter(a => !filter || a.label.toLowerCase().includes(filter.toLowerCase())),
    [candidates, filter],
  );

  const toggle = (a: { packageName: string; label: string }) =>
    setSelected(prev => {
      const next = { ...prev };
      if (next[a.packageName]) delete next[a.packageName];
      else next[a.packageName] = { packageName: a.packageName, label: a.label, countsAsDistraction: PROVISIONAL_DEFAULT_COUNTS_AS_DISTRACTION, dailyLimitMinutes: null };
      return next;
    });

  const setDistraction = (pkg: string, v: boolean) => setSelected(prev => ({ ...prev, [pkg]: { ...prev[pkg], countsAsDistraction: v } }));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.put<MonitoredAppDto[]>('/screen-time/apps', Object.values(selected));
      onSaved(res);
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  if (!candidates) return <ActivityIndicator color={colors.primary} />;
  return (
    <View>
      {loadError ? <ErrorState error={loadError} compact onRetry={load} /> : null}
      <Field label="Szukaj aplikacji" value={filter} onChangeText={setFilter} />
      {visible.map(a => {
        const sel = selected[a.packageName];
        return (
          <View key={a.packageName} style={{ backgroundColor: colors.surface, borderRadius: radii.md, padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: sel ? colors.primary : colors.border }}>
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: !!sel }} accessibilityLabel={`Monitoruj ${a.label}`} onPress={() => toggle(a)} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon name={sel ? 'checkOn' : 'checkOff'} size={24} color={sel ? colors.primary : colors.textDim} style={{ marginRight: spacing.md }} />
              <AppIcon packageName={a.packageName} label={a.label} size={36} />
              <View style={{ flex: 1, marginLeft: spacing.md }}>
                <AppText variant="bodyBold">{a.label}</AppText>
              </View>
            </Pressable>
            {sel ? (
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
                <Button title="Rozprasza mnie" small variant={sel.countsAsDistraction ? 'primary' : 'ghost'} onPress={() => setDistraction(a.packageName, true)} />
                <Button title="Neutralna" small variant={!sel.countsAsDistraction ? 'primary' : 'ghost'} onPress={() => setDistraction(a.packageName, false)} />
              </View>
            ) : null}
          </View>
        );
      })}
      <AppText variant="caption" dim>{`Wybrane: ${Object.keys(selected).length}. Ty decydujesz, co jest rozpraszaczem – nie zakładamy, że np. YouTube to strata czasu.`}</AppText>
      {error ? <ErrorState error={error} onRetry={save} /> : null}
      <Button title={saveLabel} onPress={save} loading={saving} style={{ marginTop: spacing.md }} />
    </View>
  );
}
