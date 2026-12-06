import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { CreateGoalDto, GoalDto, GoalType, MonitoredAppDto, Period, UpdateGoalDto, Visibility } from '../../shared';
import { api } from '../../api/client';
import { AppText, Button, Card, Chip, Field, Segmented, SectionTitle, Stepper } from '../../components/ui';
import { ErrorState } from '../../components/states';
import { PROVISIONAL_DEFAULT_GOAL_VISIBILITY, PROVISIONAL_UNIT_SUGGESTIONS } from '../../state/provisional';
import { colors, spacing } from '../../theme';
import { GOAL_TYPES, GOAL_TYPE_INFO, PERIODS, PERIOD_LABEL, VISIBILITIES, VISIBILITY_INFO, WEEKDAYS, isValidIsoDate } from './goalMeta';

const NEEDS_TARGET: GoalType[] = ['QUANTITATIVE', 'TIME_BASED', 'SCREEN_TIME_LIMIT'];
const HAS_RECURRENCE: GoalType[] = ['RECURRING', 'TIME_BASED', 'SCREEN_TIME_LIMIT'];
const HAS_DEADLINE: GoalType[] = ['ONE_TIME', 'QUANTITATIVE'];
const HAS_CHECKPOINTS: GoalType[] = ['ONE_TIME', 'QUANTITATIVE'];

export function GoalEditorForm({
  initial,
  onSaved,
  submitLabel = 'Zapisz cel',
}: {
  initial?: GoalDto | null;
  onSaved: (goal: GoalDto) => void;
  submitLabel?: string;
}) {
  const editing = !!initial;
  const [type, setType] = useState<GoalType>(initial?.type ?? 'ONE_TIME');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [visibility, setVisibility] = useState<Visibility>(initial?.visibility ?? PROVISIONAL_DEFAULT_GOAL_VISIBILITY);
  const [target, setTarget] = useState(initial?.targetValue != null ? String(initial.targetValue) : '');
  const [unit, setUnit] = useState(initial?.unit ?? '');
  const [deadline, setDeadline] = useState(initial?.deadline?.slice(0, 10) ?? '');
  const [period, setPeriod] = useState<Period>(initial?.recurrence?.period ?? (type === 'RECURRING' ? 'WEEK' : 'DAY'));
  const [times, setTimes] = useState(initial?.recurrence?.timesPerPeriod ?? 3);
  const [restWeekdays, setRestWeekdays] = useState<number[]>(initial?.restWeekdays ?? []);
  const [packages, setPackages] = useState<string[]>(initial?.limitedPackages ?? []);
  const [checkpoints, setCheckpoints] = useState<string[]>([]);
  const [newCheckpoint, setNewCheckpoint] = useState('');
  const [apps, setApps] = useState<MonitoredAppDto[] | null>(null);
  const [appsError, setAppsError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (type !== 'SCREEN_TIME_LIMIT' || apps) return;
    api
      .get<MonitoredAppDto[]>('/screen-time/apps')
      .then(setApps)
      .catch(setAppsError);
  }, [type, apps]);

  const errors = useMemo(() => {
    const e: Record<string, string> = {};
    if (!title.trim()) e.title = 'Nazwa jest wymagana. Nawet „coś zrobić” to jakiś start.';
    if (NEEDS_TARGET.includes(type)) {
      const n = Number(target.replace(',', '.'));
      if (!target || !Number.isFinite(n) || n <= 0) e.target = 'Podaj dodatnią liczbę.';
    }
    if (HAS_DEADLINE.includes(type) && deadline && !isValidIsoDate(deadline)) e.deadline = 'Format daty: RRRR-MM-DD.';
    if (type === 'SCREEN_TIME_LIMIT' && packages.length === 0) e.packages = 'Wybierz co najmniej jedną aplikację.';
    return e;
  }, [title, type, target, deadline, packages]);

  const buildDto = (): CreateGoalDto => {
    const dto: CreateGoalDto = { title: title.trim(), type, visibility };
    if (description.trim()) dto.description = description.trim();
    if (NEEDS_TARGET.includes(type)) dto.targetValue = Number(target.replace(',', '.'));
    if (type === 'QUANTITATIVE' && unit.trim()) dto.unit = unit.trim();
    if (type === 'TIME_BASED' || type === 'SCREEN_TIME_LIMIT') dto.unit = 'minutes';
    if (HAS_DEADLINE.includes(type) && deadline) dto.deadline = deadline;
    if (HAS_RECURRENCE.includes(type)) dto.recurrence = { period, timesPerPeriod: type === 'RECURRING' ? times : 1 };
    if (HAS_RECURRENCE.includes(type)) dto.restWeekdays = restWeekdays;
    if (type === 'SCREEN_TIME_LIMIT') dto.limitedPackages = packages;
    if (!editing && HAS_CHECKPOINTS.includes(type) && checkpoints.length) dto.checkpoints = checkpoints.map(c => ({ title: c }));
    return dto;
  };

  const save = async () => {
    setTouched(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      const dto = buildDto();
      const goal = editing
        ? await api.patch<GoalDto>(`/goals/${initial!.id}`, (({ type: _t, checkpoints: _c, ...rest }) => rest)(dto) as UpdateGoalDto)
        : await api.post<GoalDto>('/goals', dto);
      onSaved(goal);
    } catch (e) {
      setError(e);
    } finally {
      setSaving(false);
    }
  };

  const err = (k: string) => (touched ? errors[k] : undefined);
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

  return (
    <View>
      {!editing ? (
        <>
          <SectionTitle>Typ celu</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {GOAL_TYPES.map(gt => (
              <Chip key={gt} label={`${GOAL_TYPE_INFO[gt].emoji} ${GOAL_TYPE_INFO[gt].label}`} selected={gt === type} onPress={() => setType(gt)} />
            ))}
          </View>
          <AppText variant="caption" dim>
            {GOAL_TYPE_INFO[type].hint}
          </AppText>
        </>
      ) : (
        <AppText variant="caption" dim>{`Typ: ${GOAL_TYPE_INFO[type].label} (nie da się zmienić po utworzeniu)`}</AppText>
      )}

      <SectionTitle>Szczegóły</SectionTitle>
      <Field label="Nazwa" value={title} onChangeText={setTitle} placeholder="Np. Przeczytać książkę" error={err('title')} maxLength={120} />
      <Field label="Opis (opcjonalnie)" value={description} onChangeText={setDescription} multiline maxLength={500} />

      {NEEDS_TARGET.includes(type) && (
        <>
          <Field
            label={type === 'SCREEN_TIME_LIMIT' ? 'Maksymalnie minut' : type === 'TIME_BASED' ? 'Minut' : 'Wartość docelowa'}
            value={target}
            onChangeText={setTarget}
            keyboardType="numeric"
            error={err('target')}
          />
          {type === 'QUANTITATIVE' && (
            <>
              <Field label="Jednostka" value={unit} onChangeText={setUnit} placeholder="np. stron" maxLength={20} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: -spacing.sm }}>
                {PROVISIONAL_UNIT_SUGGESTIONS.map(u => (
                  <Chip key={u} label={u} selected={u === unit} onPress={() => setUnit(u)} />
                ))}
              </View>
            </>
          )}
        </>
      )}

      {HAS_RECURRENCE.includes(type) && (
        <>
          <SectionTitle>{type === 'RECURRING' ? 'Częstotliwość' : 'Okres'}</SectionTitle>
          <Segmented options={PERIODS.map(p => ({ value: p, label: `na ${PERIOD_LABEL[p]}` }))} value={period} onChange={setPeriod} />
          {type === 'RECURRING' && <Stepper label={`Razy na ${PERIOD_LABEL[period]}`} value={times} min={1} max={31} onChange={setTimes} />}
          <AppText variant="bodyBold" style={{ marginTop: spacing.md }}>
            Stałe dni odpoczynku
          </AppText>
          <AppText variant="caption" dim>
            W te dni cel jest wstrzymany – bez roastów i bez utraty serii.
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: spacing.sm }}>
            {WEEKDAYS.map(d => (
              <Chip key={d.n} label={d.short} selected={restWeekdays.includes(d.n)} onPress={() => setRestWeekdays(toggle(restWeekdays, d.n))} />
            ))}
          </View>
        </>
      )}

      {HAS_DEADLINE.includes(type) && (
        <Field label="Termin (opcjonalnie, RRRR-MM-DD)" value={deadline} onChangeText={setDeadline} placeholder="2026-12-31" error={err('deadline')} maxLength={10} />
      )}

      {type === 'SCREEN_TIME_LIMIT' && (
        <>
          <SectionTitle>Aplikacje objęte limitem</SectionTitle>
          {appsError ? <ErrorState error={appsError} compact onRetry={() => { setAppsError(null); setApps(null); }} /> : null}
          {apps && apps.length === 0 ? (
            <AppText dim>Nie masz jeszcze monitorowanych aplikacji. Dodaj je w Profil → Monitorowane aplikacje.</AppText>
          ) : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {(apps ?? []).map(a => (
              <Chip key={a.packageName} label={a.label} selected={packages.includes(a.packageName)} onPress={() => setPackages(toggle(packages, a.packageName))} />
            ))}
          </View>
          {err('packages') ? <AppText variant="caption" style={{ color: colors.danger }}>{err('packages')}</AppText> : null}
        </>
      )}

      {!editing && HAS_CHECKPOINTS.includes(type) && (
        <>
          <SectionTitle>Checkpointy (opcjonalnie)</SectionTitle>
          {checkpoints.map((c, i) => (
            <Card key={`${c}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.md }}>
              <AppText style={{ flex: 1 }}>{`${i + 1}. ${c}`}</AppText>
              <Button title="✕" variant="ghost" small accessibilityLabel={`Usuń checkpoint ${c}`} onPress={() => setCheckpoints(checkpoints.filter((_, j) => j !== i))} />
            </Card>
          ))}
          <Field label="Nowy checkpoint" value={newCheckpoint} onChangeText={setNewCheckpoint} maxLength={120} onSubmitEditing={() => {
            if (newCheckpoint.trim()) { setCheckpoints([...checkpoints, newCheckpoint.trim()]); setNewCheckpoint(''); }
          }} />
          <Button
            title="+ Dodaj checkpoint"
            variant="secondary"
            small
            disabled={!newCheckpoint.trim()}
            onPress={() => {
              setCheckpoints([...checkpoints, newCheckpoint.trim()]);
              setNewCheckpoint('');
            }}
          />
        </>
      )}

      <SectionTitle>Widoczność</SectionTitle>
      <Segmented options={VISIBILITIES.map(v => ({ value: v, label: VISIBILITY_INFO[v].label }))} value={visibility} onChange={setVisibility} />
      <AppText variant="caption" dim>
        {VISIBILITY_INFO[visibility].hint}
      </AppText>

      {error ? <View style={{ marginTop: spacing.md }}><ErrorState error={error} onRetry={save} /></View> : null}
      <Button title={submitLabel} onPress={save} loading={saving} style={{ marginTop: spacing.lg }} />
    </View>
  );
}
