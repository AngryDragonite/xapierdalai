import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { AchievementDto, LegendaryPraiseDto } from '../../shared';
import { ApiError, api, describeError } from '../../api/client';
import { useApiQuery } from '../../api/useApiQuery';
import { useSession } from '../../state/session';
import { PROVISIONAL_USER_AVATARS, PROVISIONAL_XP_HISTORY_LIMIT } from '../../state/provisional';
import { PERSONALITY_INFO, ROAST_LEVEL_INFO } from '../../copy';
import { UserAvatar } from '../../components/Character';
import { EmojiPicker } from '../../components/pickers';
import { AppText, Button, Card, Field, IconLabel, ProgressBar, Screen, SectionTitle } from '../../components/ui';
import { ErrorState, LoadingState, OfflineBanner } from '../../components/states';
import { LegendaryPraiseModal } from '../../components/rewards/LegendaryPraiseModal';
import type { RootStackParamList } from '../../navigation/types';
import { colors, radii, spacing } from '../../theme';
import { Icon, type IconName } from '../../components/Icon';

type Streaks = { global: { current: number; longest: number; history: unknown }; goals: { goalId: string; current: number; longest: number }[] };
type XpRow = { amount: number; reason: string; createdAt: string };

const SETTINGS: { route: keyof RootStackParamList; label: string; icon: IconName }[] = [
  { route: 'SettingsCharacter', label: 'Postać i poziom roastu', icon: 'mask' },
  { route: 'SettingsNotifications', label: 'Powiadomienia', icon: 'bell' },
  { route: 'SettingsPrivacy', label: 'Prywatność, tracking i zabawy', icon: 'lock' },
  { route: 'MonitoredAppsSettings', label: 'Monitorowane aplikacje', icon: 'phone' },
  { route: 'SettingsAccount', label: 'Konto i usuwanie danych', icon: 'user' },
];

export default function ProfileScreen() {
  const navigation = useNavigation();
  const { me, refreshMe, offline, pendingOps, updateProfile } = useSession();
  const achievements = useApiQuery<AchievementDto[]>('/gamification/achievements');
  const streaks = useApiQuery<Streaks>('/gamification/streaks');
  const xp = useApiQuery<XpRow[]>(`/gamification/xp-history?limit=${PROVISIONAL_XP_HISTORY_LIMIT}`);
  const [legendary, setLegendary] = useState<LegendaryPraiseDto | null>(null);
  const [legendaryError, setLegendaryError] = useState<string | null>(null);
  const [showLegendary, setShowLegendary] = useState(false);
  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);

  const unlocked = !!me?.profile.legendaryPraiseUnlocked;
  const loadLegendary = useCallback(async () => {
    if (!unlocked) return;
    try {
      setLegendary(await api.get<LegendaryPraiseDto>('/gamification/legendary'));
      setLegendaryError(null);
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) setLegendaryError(describeError(e));
    }
  }, [unlocked]);

  const reloadAll = useCallback(() => {
    refreshMe().catch(() => undefined);
    achievements.reload({ silent: true });
    streaks.reload({ silent: true });
    xp.reload({ silent: true });
    loadLegendary();
  }, [refreshMe, achievements.reload, streaks.reload, xp.reload, loadLegendary]); // eslint-disable-line react-hooks/exhaustive-deps

  useFocusEffect(reloadAll);

  if (!me) return <Screen><LoadingState /></Screen>;
  const p = me.profile;

  const saveProfile = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await updateProfile({ username: username.trim(), avatar });
      setEditing(false);
    } catch (e) {
      setSaveError(e);
    } finally {
      setSaving(false);
    }
  };

  const unlockedAch = (achievements.data ?? []).filter(a => a.unlockedAt);
  const lockedAch = (achievements.data ?? []).filter(a => !a.unlockedAt);

  return (
    <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={reloadAll} tintColor={colors.primary} />}>
      <OfflineBanner offline={offline} pending={pendingOps} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <UserAvatar avatar={p.avatar} size={64} />
          <View style={{ flex: 1 }}>
            <AppText variant="h1">{p.username}</AppText>
            <AppText dim>{`Poziom ${p.level} · ${p.rank}`}</AppText>
          </View>
          <Button
            title="Edytuj"
            variant="ghost"
            small
            onPress={() => {
              setUsername(p.username);
              setAvatar(p.avatar);
              setEditing(v => !v);
            }}
          />
        </View>
        <View style={{ marginTop: spacing.md }}>
          <ProgressBar value={p.xpForNextLevel > 0 ? p.xpIntoLevel / p.xpForNextLevel : 0} color={colors.accent} label="XP do następnego poziomu" />
          <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>{`${p.xp} XP łącznie · ${p.xpIntoLevel}/${p.xpForNextLevel} do następnego poziomu`}</AppText>
        </View>
        <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>
          {`${PERSONALITY_INFO[me.settings.personality].name} · poziom roastu ${me.settings.roastLevel} (${ROAST_LEVEL_INFO[me.settings.roastLevel].name})`}
        </AppText>
      </Card>

      {editing && (
        <Card>
          <Field label="Nazwa użytkownika" value={username} onChangeText={setUsername} autoCapitalize="none" maxLength={30} />
          <EmojiPicker options={PROVISIONAL_USER_AVATARS} value={avatar} onChange={setAvatar} />
          {saveError ? <ErrorState error={saveError} onRetry={saveProfile} /> : null}
          <Button title="Zapisz" onPress={saveProfile} loading={saving} disabled={!username.trim()} style={{ marginTop: spacing.md }} />
        </Card>
      )}

      {unlocked && (
        <Pressable accessibilityRole="button" onPress={() => legendary && setShowLegendary(true)}>
          <Card accent={colors.legendary}>
            <IconLabel icon="medal" variant="bodyBold" color={colors.legendary} size={18}>
              Legendarna pochwała zdobyta
            </IconLabel>
            {legendary ? (
              <AppText dim numberOfLines={2}>
                {legendary.message}
              </AppText>
            ) : null}
            {legendaryError ? <AppText variant="caption" style={{ color: colors.danger }}>{legendaryError}</AppText> : null}
          </Card>
        </Pressable>
      )}
      {showLegendary && legendary ? <LegendaryPraiseModal praise={legendary} username={p.username} onClose={() => setShowLegendary(false)} /> : null}

      <SectionTitle>Serie</SectionTitle>
      {streaks.data ? (
        <Card>
          <IconLabel icon="flame" variant="bodyBold" color={colors.accent} size={18}>{`Globalna: ${streaks.data.global.current} dni`}</IconLabel>
          <AppText dim>{`Rekord: ${streaks.data.global.longest} dni`}</AppText>
          {streaks.data.goals.length > 0 ? (
            <AppText variant="caption" dim style={{ marginTop: spacing.xs }}>
              {`Najlepsza seria celu: ${Math.max(...streaks.data.goals.map(g => g.longest))}`}
            </AppText>
          ) : null}
        </Card>
      ) : streaks.loading ? (
        <LoadingState />
      ) : (
        <ErrorState error={streaks.error} compact onRetry={() => streaks.reload()} />
      )}

      <SectionTitle>Osiągnięcia</SectionTitle>
      {achievements.data ? (
        <Card>
          {unlockedAch.length === 0 ? <AppText dim>Jeszcze nic. Ale kto by się spodziewał.</AppText> : null}
          {unlockedAch.map(a => (
            <View key={a.code} style={{ paddingVertical: spacing.xs }}>
              <IconLabel icon="trophy" variant="bodyBold" color={colors.accent} size={18}>{a.title}</IconLabel>
              <AppText variant="caption" dim>
                {`${a.description} · ${new Date(a.unlockedAt!).toLocaleDateString('pl-PL')}`}
              </AppText>
            </View>
          ))}
          {lockedAch.length > 0 ? (
            <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>{`Do zdobycia: ${lockedAch.map(a => a.title).join(', ')}`}</AppText>
          ) : null}
        </Card>
      ) : achievements.loading ? (
        <LoadingState />
      ) : (
        <ErrorState error={achievements.error} compact onRetry={() => achievements.reload()} />
      )}

      <SectionTitle>Historia XP</SectionTitle>
      {xp.data ? (
        <Card>
          {xp.data.length === 0 ? <AppText dim>Pusto.</AppText> : null}
          {xp.data.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', paddingVertical: 3 }}>
              <AppText variant="caption" style={{ flex: 1 }}>
                {r.reason}
              </AppText>
              <AppText variant="caption" style={{ color: r.amount >= 0 ? colors.success : colors.danger, marginHorizontal: spacing.sm }}>
                {`${r.amount >= 0 ? '+' : ''}${r.amount} XP`}
              </AppText>
              <AppText variant="caption" dim>
                {new Date(r.createdAt).toLocaleDateString('pl-PL')}
              </AppText>
            </View>
          ))}
        </Card>
      ) : xp.loading ? (
        <LoadingState />
      ) : (
        <ErrorState error={xp.error} compact onRetry={() => xp.reload()} />
      )}

      <SectionTitle>Ustawienia</SectionTitle>
      {SETTINGS.map(s => (
        <Pressable
          key={s.route}
          accessibilityRole="button"
          accessibilityLabel={s.label}
          onPress={() => navigation.navigate(s.route as never)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.md,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: spacing.md,
            marginBottom: spacing.sm,
            opacity: pressed ? 0.85 : 1,
          })}>
          <Icon name={s.icon} size={22} color={colors.primary} />
          <AppText variant="bodyBold" style={{ flex: 1 }}>
            {s.label}
          </AppText>
          <Icon name="chevronRight" size={18} color={colors.textDim} />
        </Pressable>
      ))}
    </Screen>
  );
}
