/**
 * Social (spec §5.4, §15): friends, groups, activity feed, received taunts.
 * Default export imported by mobile-core navigation. Optional route param `{ section }`
 * (used by push routing: TAUNT → taunts).
 */
import React, { useEffect, useState } from 'react';
import { RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NavigationProp, RouteProp } from '@react-navigation/native';
import Share from 'react-native-share';
import { api } from '../../api/client';
import { useSession } from '../../state/session';
import type { ActivityEventDto, FriendDto, GroupDto, PublicUserDto, ReactionType, TauntDto } from '../../shared';
import { copy } from '../../features/copy';
import { formatDate } from '../../features/format';
import { useAsync, useBusy } from '../../features/hooks';
import { confirmAndReport, showError } from '../../features/moderation';
import { ROUTES } from '../../features/routes';
import type { FeatureParamList, SocialSection } from '../../features/routes';
import TauntModal from '../../features/TauntModal';
import type { TauntTarget } from '../../features/TauntModal';
import { Badge, Btn, Card, EmptyState, ErrorBox, LoadingView, Segmented, colors, s } from '../../features/ui';
import { appAlert } from '../../components/Dialog';

const REACTIONS: ReactionType[] = ['RESPECT', 'LOL', 'DONT_BELIEVE'];

export default function SocialScreen() {
  const route = useRoute<RouteProp<FeatureParamList, 'Social'>>();
  const [section, setSection] = useState<SocialSection>(route.params?.section ?? 'friends');
  const [tauntTarget, setTauntTarget] = useState<TauntTarget | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (route.params?.section) setSection(route.params.section);
  }, [route.params?.section]);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={false} onRefresh={() => setRefreshKey(k => k + 1)} />}>
        <Text style={s.h1}>{copy.social.title}</Text>
        <Segmented
          options={(Object.keys(copy.social.tabs) as SocialSection[]).map(k => ({ key: k, label: copy.social.tabs[k] }))}
          value={section}
          onChange={setSection}
        />
        {section === 'friends' ? <FriendsSection key={refreshKey} onTaunt={u => setTauntTarget({ user: u })} /> : null}
        {section === 'groups' ? <GroupsSection key={refreshKey} /> : null}
        {section === 'feed' ? <FeedSection key={refreshKey} onTaunt={setTauntTarget} /> : null}
        {section === 'taunts' ? <TauntsSection key={refreshKey} /> : null}
        <TauntModal target={tauntTarget} onClose={() => setTauntTarget(null)} />
      </ScrollView>
    </SafeAreaView>
  );
}

// ───────────────────────── friends

function UserLine({ user, extra }: { user: PublicUserDto; extra?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={s.text}>
        {user.username} <Text style={s.dim}>· poz. {user.level} · {user.rank}</Text>
      </Text>
      {user.weeklyTitle ? <Badge label={user.weeklyTitle} tone="warn" /> : null}
      {extra ? <Text style={s.dim}>{extra}</Text> : null}
    </View>
  );
}

function FriendsSection({ onTaunt }: { onTaunt: (u: PublicUserDto) => void }) {
  const friends = useAsync(() => api.get<FriendDto[]>('/friends'), []);
  const [username, setUsername] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const { busy, runBusy } = useBusy();

  const add = () =>
    runBusy('add', async () => {
      const u = username.trim();
      if (!u) return;
      try {
        await api.post<FriendDto>('/friends/requests', { username: u });
        setUsername('');
        setInfo(copy.social.friendRequested);
        await friends.reload();
      } catch (e) {
        showError(e);
      }
    });

  const act = (key: string, fn: () => Promise<unknown>) =>
    runBusy(key, async () => {
      try {
        await fn();
        await friends.reload();
      } catch (e) {
        showError(e);
      }
    });

  const confirm = (msg: string, onYes: () => void) =>
    appAlert(copy.common.confirm, msg, [
      { text: copy.common.cancel, style: 'cancel' },
      { text: copy.common.confirm, style: 'destructive', onPress: onYes },
    ]);

  const list = friends.data ?? [];
  const pendingIn = list.filter(f => f.status === 'PENDING_IN');
  const pendingOut = list.filter(f => f.status === 'PENDING_OUT');
  const accepted = list.filter(f => f.status === 'FRIENDS');

  return (
    <>
      <Card>
        <View style={s.row}>
          <TextInput
            style={s.input}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={copy.social.addFriendPlaceholder}
            placeholderTextColor={colors.muted}
            value={username}
            onChangeText={setUsername}
            onSubmitEditing={add}
          />
          <Btn title={copy.social.addFriend} busy={!!busy.add} disabled={!username.trim()} onPress={add} />
        </View>
        {info ? <Text style={s.dim}>{info}</Text> : null}
      </Card>

      {friends.loading && !friends.data ? <LoadingView /> : null}
      {friends.error && !friends.data ? <ErrorBox error={friends.error} onRetry={friends.reload} /> : null}

      {pendingIn.length > 0 ? (
        <Card>
          <Text style={s.h3}>{copy.social.pendingIn}</Text>
          {pendingIn.map(f => (
            <View key={f.user.id} style={s.between}>
              <UserLine user={f.user} />
              <Btn title={copy.social.accept} small busy={!!busy['acc' + f.user.id]} onPress={() => act('acc' + f.user.id, () => api.post(`/friends/${f.user.id}/accept`))} />
              <Btn title={copy.social.remove} kind="ghost" small onPress={() => act('rm' + f.user.id, () => api.del(`/friends/${f.user.id}`))} />
            </View>
          ))}
        </Card>
      ) : null}

      {pendingOut.length > 0 ? (
        <Card>
          <Text style={s.h3}>{copy.social.pendingOut}</Text>
          {pendingOut.map(f => (
            <View key={f.user.id} style={s.between}>
              <UserLine user={f.user} />
              <Btn title={copy.common.cancel} kind="ghost" small onPress={() => act('rm' + f.user.id, () => api.del(`/friends/${f.user.id}`))} />
            </View>
          ))}
        </Card>
      ) : null}

      {friends.data ? (
        <Card>
          <Text style={s.h3}>{copy.social.friends}</Text>
          {accepted.length === 0 ? <EmptyState title={copy.social.noFriends} hint={copy.social.noFriendsHint} /> : null}
          {accepted.map(f => (
            <View key={f.user.id} style={{ gap: 6, paddingVertical: 6, borderTopWidth: 1, borderColor: colors.border }}>
              <UserLine user={f.user} />
              <View style={[s.row, { flexWrap: 'wrap' }]}>
                <Btn title={copy.social.sendTaunt} small onPress={() => onTaunt(f.user)} />
                <Btn
                  title={copy.social.remove}
                  kind="secondary"
                  small
                  onPress={() => confirm(copy.social.confirmRemove(f.user.username), () => act('rm' + f.user.id, () => api.del(`/friends/${f.user.id}`)))}
                />
                <Btn
                  title={copy.social.block}
                  kind="danger"
                  small
                  onPress={() => confirm(copy.social.confirmBlock(f.user.username), () => act('bl' + f.user.id, () => api.post(`/blocks/${f.user.id}`)))}
                />
                <Btn title={copy.group.reportUser} kind="ghost" small onPress={() => confirmAndReport('USER', f.user.id)} />
              </View>
            </View>
          ))}
        </Card>
      ) : null}
    </>
  );
}

// ───────────────────────── groups

export async function shareGroupInvite(g: Pick<GroupDto, 'name' | 'inviteCode'>) {
  try {
    await Share.open({ title: g.name, message: copy.social.inviteMessage(g.name, g.inviteCode), failOnCancel: false });
  } catch (e) {
    showError(e);
  }
}

function GroupsSection() {
  const nav = useNavigation<NavigationProp<FeatureParamList>>();
  const groups = useAsync(() => api.get<GroupDto[]>('/groups'), []);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const { busy, runBusy } = useBusy();

  const create = () =>
    runBusy('create', async () => {
      if (!name.trim()) return;
      try {
        const g = await api.post<GroupDto>('/groups', { name: name.trim() });
        setName('');
        setInfo(copy.social.groupCreated);
        await groups.reload();
        nav.navigate(ROUTES.GroupDetail, { groupId: g.id });
      } catch (e) {
        showError(e);
      }
    });

  const join = () =>
    runBusy('join', async () => {
      if (!code.trim()) return;
      try {
        const g = await api.post<GroupDto>('/groups/join', { inviteCode: code.trim() });
        setCode('');
        setInfo(copy.social.joined(g.name));
        await groups.reload();
      } catch (e) {
        showError(e);
      }
    });

  return (
    <>
      <Card>
        <View style={s.row}>
          <TextInput style={s.input} placeholder={copy.social.createGroupPlaceholder} placeholderTextColor={colors.muted} value={name} onChangeText={setName} />
          <Btn title={copy.social.createGroup} busy={!!busy.create} disabled={!name.trim()} onPress={create} />
        </View>
        <View style={s.row}>
          <TextInput
            style={s.input}
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder={copy.social.joinPlaceholder}
            placeholderTextColor={colors.muted}
            value={code}
            onChangeText={setCode}
          />
          <Btn title={copy.social.join} kind="secondary" busy={!!busy.join} disabled={!code.trim()} onPress={join} />
        </View>
        {info ? <Text style={s.dim}>{info}</Text> : null}
      </Card>

      {groups.loading && !groups.data ? <LoadingView /> : null}
      {groups.error && !groups.data ? <ErrorBox error={groups.error} onRetry={groups.reload} /> : null}
      {groups.data && groups.data.length === 0 ? <EmptyState title={copy.social.noGroups} /> : null}
      {(groups.data ?? []).map(g => (
        <Card key={g.id}>
          <View style={s.between}>
            <View style={{ flex: 1 }}>
              <Text style={s.h3}>{g.name}</Text>
              <Text style={s.dim}>
                {copy.social.members(g.members.length)} · kod: {g.inviteCode}
                {g.muted ? ` · ${copy.group.muted}` : ''}
              </Text>
            </View>
            <Btn title={copy.social.shareInvite} kind="secondary" small onPress={() => shareGroupInvite(g)} />
            <Btn title="›" small onPress={() => nav.navigate(ROUTES.GroupDetail, { groupId: g.id })} accessibilityLabel={`Otwórz ${g.name}`} />
          </View>
        </Card>
      ))}
    </>
  );
}

// ───────────────────────── feed

export function toggleReactionLocal(ev: ActivityEventDto, type: ReactionType): ActivityEventDto {
  const existing = ev.reactions.find(r => r.type === type);
  const reactions = existing
    ? ev.reactions.map(r => (r.type === type ? { ...r, mine: !r.mine, count: Math.max(0, r.count + (r.mine ? -1 : 1)) } : r))
    : [...ev.reactions, { type, count: 1, mine: true }];
  return { ...ev, reactions };
}

function FeedSection({ onTaunt }: { onTaunt: (t: TauntTarget) => void }) {
  const { me } = useSession();
  const [items, setItems] = useState<ActivityEventDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);

  const load = async (next: string | null) => {
    setLoading(true);
    try {
      const res = await api.get<{ items: ActivityEventDto[]; nextCursor: string | null }>(
        `/feed${next ? `?cursor=${encodeURIComponent(next)}` : ''}`,
      );
      setItems(prev => (next ? [...prev, ...res.items] : res.items));
      setCursor(res.nextCursor);
      setError(null);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(null);
  }, []);

  const react = async (ev: ActivityEventDto, type: ReactionType) => {
    const before = items;
    setItems(list => list.map(x => (x.id === ev.id ? toggleReactionLocal(x, type) : x)));
    try {
      await api.post(`/feed/${ev.id}/reactions`, { type });
    } catch (e) {
      setItems(before); // roll back optimistic toggle
      showError(e);
    }
  };

  return (
    <>
      {error && items.length === 0 ? <ErrorBox error={error} onRetry={() => load(null)} /> : null}
      {!loading && !error && items.length === 0 ? <EmptyState title={copy.social.noFeed} /> : null}
      {items.map(ev => {
        const text = (copy.social.activity[ev.type] as (p: ActivityEventDto['payload']) => string)?.(ev.payload) ?? ev.type;
        const isMe = ev.actor.id === me?.profile.id;
        return (
          <Card key={ev.id}>
            <Text style={s.text}>
              <Text style={{ fontWeight: '700' }}>{ev.actor.username}</Text> {text}
            </Text>
            <Text style={s.dim}>{formatDate(ev.createdAt)}</Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              {REACTIONS.map(t => {
                const r = ev.reactions.find(x => x.type === t);
                // own activity: reactions are read-only (counts only), you can't respect or LOL yourself
                if (isMe) {
                  return r?.count ? (
                    <Text key={t} style={s.dim}>
                      {`${copy.social.reactions[t]} ${r.count}`}
                    </Text>
                  ) : null;
                }
                return (
                  <Btn
                    key={t}
                    small
                    kind={r?.mine ? 'primary' : 'secondary'}
                    title={`${copy.social.reactions[t]}${r?.count ? ` ${r.count}` : ''}`}
                    accessibilityLabel={`${copy.social.reactions[t]}${r?.mine ? ' (zaznaczone)' : ''}`}
                    onPress={() => react(ev, t)}
                  />
                );
              })}
              {!isMe ? <Btn small kind="ghost" title={copy.social.sendTaunt} onPress={() => onTaunt({ user: ev.actor, eventId: ev.id })} /> : null}
            </View>
          </Card>
        );
      })}
      {items.some(ev => ev.reactions.some(r => r.type === 'DONT_BELIEVE' && r.mine)) ? <Text style={s.dim}>{copy.social.dontBelieveNote}</Text> : null}
      {loading ? <LoadingView /> : null}
      {error && items.length > 0 ? <ErrorBox error={error} onRetry={() => load(cursor)} /> : null}
      {cursor && !loading ? <Btn title={copy.social.loadMore} kind="secondary" onPress={() => load(cursor)} /> : null}
    </>
  );
}

// ───────────────────────── taunts

function TauntsSection() {
  const taunts = useAsync(() => api.get<TauntDto[]>('/taunts'), []);
  const { busy, runBusy } = useBusy();

  const markRead = (t: TauntDto) =>
    runBusy(t.id, async () => {
      try {
        await api.post(`/taunts/${t.id}/read`);
        taunts.setData(list => (list ?? []).map(x => (x.id === t.id ? { ...x, readAt: new Date().toISOString() } : x)));
      } catch (e) {
        showError(e);
      }
    });

  if (taunts.loading && !taunts.data) return <LoadingView />;
  if (taunts.error && !taunts.data) return <ErrorBox error={taunts.error} onRetry={taunts.reload} />;
  const list = taunts.data ?? [];
  if (list.length === 0) return <EmptyState title={copy.social.noTaunts} />;
  return (
    <>
      {list.map(t => (
        <Card key={t.id} style={t.readAt ? undefined : { borderWidth: 1, borderColor: colors.accent }}>
          <View style={s.between}>
            <Text style={s.h3}>{t.from.username}</Text>
            {t.aiGenerated ? <Badge label={copy.social.aiBadge} tone="warn" /> : null}
          </View>
          <Text style={s.text}>„{t.text}”</Text>
          <Text style={s.dim}>{formatDate(t.createdAt)}</Text>
          <View style={s.row}>
            {!t.readAt ? <Btn title={copy.social.markRead} small busy={!!busy[t.id]} onPress={() => markRead(t)} /> : null}
            <Btn title={copy.common.report} kind="ghost" small onPress={() => confirmAndReport('TAUNT', t.id)} />
          </View>
        </Card>
      ))}
    </>
  );
}
