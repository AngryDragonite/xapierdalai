/** Send-taunt modal (spec §15): predefined templates + "let AI make something up". No free text (no open chat). */
import React, { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Text } from '../components/Text';
import { ApiError, api } from '../api/client';
import { TAUNT_TEMPLATES } from '../shared';
import type { PublicUserDto, TauntDto } from '../shared';
import { copy, describeError } from './copy';
import { useBusy } from './hooks';
import { Btn, colors, s } from './ui';

export interface TauntTarget {
  user: PublicUserDto;
  eventId?: string;
  groupId?: string;
}

export function tauntErrorMessage(e: unknown): { headline: string; details: string } {
  const d = describeError(e);
  if (e instanceof ApiError && e.status === 429) return { headline: copy.social.tauntRateLimited, details: d.details };
  if (e instanceof ApiError && e.status === 403) return { headline: copy.social.tauntsDisabled, details: d.details };
  return d;
}

export default function TauntModal({ target, onClose }: { target: TauntTarget | null; onClose: () => void }) {
  const { busy, runBusy } = useBusy();
  const [result, setResult] = useState<{ ok: boolean; headline: string; details?: string } | null>(null);

  const send = (templateKey: string | null) =>
    runBusy('send', async () => {
      if (!target) return;
      try {
        await api.post<TauntDto>('/taunts', {
          toUserId: target.user.id,
          ...(templateKey ? { templateKey } : { ai: true }),
          ...(target.eventId ? { eventId: target.eventId } : {}),
          ...(target.groupId ? { groupId: target.groupId } : {}),
        });
        setResult({ ok: true, headline: copy.social.tauntSent });
      } catch (e) {
        setResult({ ok: false, ...tauntErrorMessage(e) });
      }
    });

  const close = () => {
    setResult(null);
    onClose();
  };

  return (
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
        <View style={[s.card, { gap: 10 }]}>
          <Text style={s.h2}>{target ? copy.social.tauntTitle(target.user.username) : ''}</Text>
          {result ? (
            <>
              <Text style={s.text}>{result.headline}</Text>
              {result.details ? (
                <Text style={s.dim} selectable>
                  {result.details}
                </Text>
              ) : null}
              <View style={s.row}>
                {!result.ok ? <Btn title={copy.common.retry} kind="secondary" onPress={() => setResult(null)} /> : null}
                <Btn title={copy.common.close} onPress={close} />
              </View>
            </>
          ) : (
            <>
              {TAUNT_TEMPLATES.map(t => (
                <Pressable
                  key={t.key}
                  accessibilityRole="button"
                  disabled={!!busy.send}
                  onPress={() => send(t.key)}
                  style={{ padding: 10, borderRadius: 10, backgroundColor: colors.cardAlt }}>
                  <Text style={s.text}>{t.text}</Text>
                </Pressable>
              ))}
              <Btn title={copy.social.tauntAi} busy={!!busy.send} onPress={() => send(null)} />
              <Text style={s.dim}>{copy.social.tauntAiHint}</Text>
              <Btn title={copy.common.cancel} kind="ghost" onPress={close} />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}
