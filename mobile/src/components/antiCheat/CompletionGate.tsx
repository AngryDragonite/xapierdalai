import React, { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Modal, Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { Text } from '../Text';
import { PROVISIONAL_DEFAULTS } from '../../shared';
import { uuidv4 } from '../../api/uuid';
import { useSession } from '../../state/session';
import { UI, hasRealStats, statsConfrontation, t, tAll, type CopyContext, type RealStats } from '../../copy';
import { colors, radii, spacing, typography } from '../../theme';
import { AppText, Button } from '../ui';
import { ErrorState } from '../states';
import { chooseMechanic, defaultLimits, gateReducer, initGate, type GateEvent, type GateState, type Mechanic } from './machine';

export interface CompletionRequest {
  /** called exactly once, only after the gate confirms; receives the ONE clientOpId for this intent */
  onConfirmed: (clientOpId: string) => Promise<void>;
  /** real numbers for the stats confrontation (omit if not available – mechanic is then never chosen) */
  stats?: RealStats | null;
}

interface GateTexts {
  title: string;
  dodge: string[];
  runawayFinal: string;
  broken: string[];
  brokenFinal: string;
  questions: string[];
  verdict: string;
  credibility: string[];
  credibilityResult: string;
  stats: string[];
  completed: string;
}

interface ActiveGate {
  clientOpId: string;
  request: CompletionRequest;
  texts: GateTexts;
  initial: GateState;
  reduceMotion: boolean;
  resolve: (confirmed: boolean) => void;
}

interface GateApi {
  /** resolves true when confirmed AND onConfirmed succeeded, false when cancelled / already busy */
  requestCompletion: (req: CompletionRequest) => Promise<boolean>;
  busy: boolean;
}

const GateContext = createContext<GateApi>({
  requestCompletion: async req => {
    await req.onConfirmed(uuidv4());
    return true;
  },
  busy: false,
});

/** Hook: wraps a completion so it may (randomly, opt-out) run one fake anti-cheat gag first (spec §11). */
export const useCompletionGate = () => useContext(GateContext);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function buildTexts(ctx: CopyContext, questions: number, stats: RealStats | null | undefined): GateTexts {
  return {
    title: t('acTitle', ctx),
    dodge: tAll('acRunawayDodge', ctx),
    runawayFinal: t('acRunawayFinal', ctx),
    broken: tAll('acBrokenSequence', ctx),
    brokenFinal: t('acBrokenFinal', ctx),
    questions: shuffle(tAll('acInterrogationQuestions', ctx)).slice(0, questions),
    verdict: t('acInterrogationVerdict', ctx),
    credibility: tAll('acCredibilityProgress', ctx),
    credibilityResult: t('acCredibilityResult', ctx),
    stats: stats ? statsConfrontation(ctx, stats) : [],
    completed: t('taskCompleted', ctx),
  };
}

export function CompletionGateProvider({ children }: { children: React.ReactNode }) {
  const { me } = useSession();
  const [active, setActive] = useState<ActiveGate | null>(null);
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);

  const release = useCallback((gate: ActiveGate, confirmed: boolean) => {
    busyRef.current = false;
    setBusy(false);
    setActive(null);
    gate.resolve(confirmed);
  }, []);

  const requestCompletion = useCallback(
    async (request: CompletionRequest): Promise<boolean> => {
      if (busyRef.current) return false; // double tap guard – one intent at a time
      busyRef.current = true;
      setBusy(true);
      const clientOpId = uuidv4();
      const [reduceMotion, screenReader] = await Promise.all([
        AccessibilityInfo.isReduceMotionEnabled().catch(() => false),
        AccessibilityInfo.isScreenReaderEnabled().catch(() => false),
      ]);
      const settings = me?.settings;
      const mechanic: Mechanic | null = chooseMechanic({
        enabled: settings?.fakeAntiCheatEnabled ?? false,
        // TODO(spec §11): probability provisional (shared PROVISIONAL_DEFAULTS)
        probability: PROVISIONAL_DEFAULTS.fakeAntiCheatProbability,
        reduceMotion,
        screenReader,
        hasStats: hasRealStats(request.stats),
      });
      if (!mechanic) {
        try {
          await request.onConfirmed(clientOpId);
        } finally {
          busyRef.current = false;
          setBusy(false);
        }
        return true;
      }
      const limits = defaultLimits();
      const ctx: CopyContext = { personality: settings?.personality ?? PROVISIONAL_DEFAULTS.personality, level: settings?.roastLevel ?? 1 };
      return new Promise<boolean>(resolve =>
        setActive({
        resolve,
        clientOpId,
        request,
        texts: buildTexts(ctx, limits.questions, request.stats),
        initial: initGate(mechanic, limits, Date.now()),
        reduceMotion: reduceMotion || screenReader,
      }),
      );
    },
    [me?.settings],
  );

  const value = useMemo(() => ({ requestCompletion, busy }), [requestCompletion, busy]);
  return (
    <GateContext.Provider value={value}>
      {children}
      {active ? <GateModal key={active.clientOpId} gate={active} onClose={ok => release(active, ok)} /> : null}
    </GateContext.Provider>
  );
}

/** Declarative variant: a "Zaliczone" button that goes through the gate. */
export function CompletionGate({
  onConfirmed,
  stats,
  title = UI.done,
  disabled,
  small,
}: CompletionRequest & { title?: string; disabled?: boolean; small?: boolean }) {
  const { requestCompletion, busy } = useCompletionGate();
  return <Button title={title} small={small} disabled={disabled} loading={busy} onPress={() => requestCompletion({ onConfirmed, stats })} />;
}

// ───────────────────────── modal

type Reducer = { state: GateState; confirmCount: number };

function GateModal({ gate, onClose: onCloseRaw }: { gate: ActiveGate; onClose: (confirmed: boolean) => void }) {
  const closed = useRef(false);
  const closeRef = useRef(onCloseRaw);
  closeRef.current = onCloseRaw;
  const onClose = useCallback((confirmed: boolean) => {
    if (closed.current) return;
    closed.current = true;
    closeRef.current(confirmed);
  }, []);
  const [{ state, confirmCount }, dispatch] = useReducer(
    (r: Reducer, e: GateEvent): Reducer => {
      const tr = gateReducer(r.state, e);
      return { state: tr.state, confirmCount: r.confirmCount + (tr.confirm ? 1 : 0) };
    },
    { state: gate.initial, confirmCount: 0 },
  );
  const [submit, setSubmit] = useState<{ status: 'idle' | 'sending' | 'error'; error?: unknown }>({ status: 'idle' });
  const fired = useRef(false);
  const { texts } = gate;

  const send = useCallback(async () => {
    setSubmit({ status: 'sending' });
    try {
      // same clientOpId on every retry → idempotent server side
      await gate.request.onConfirmed(gate.clientOpId);
      onClose(true);
    } catch (error) {
      setSubmit({ status: 'error', error });
    }
  }, [gate, onClose]);

  // the single API call: fires on the first (and only) confirm transition
  useEffect(() => {
    if (confirmCount > 0 && !fired.current) {
      fired.current = true;
      send();
    }
  }, [confirmCount, send]);

  useEffect(() => {
    if (state.phase === 'CANCELLED') onClose(false);
  }, [state.phase, onClose]);

  // clock for credibility analysis + hard max duration
  useEffect(() => {
    if (state.phase !== 'CHALLENGE') return;
    const id = setInterval(() => dispatch({ type: 'TICK', now: Date.now() }), 200);
    return () => clearInterval(id);
  }, [state.phase]);

  const tap = () => dispatch({ type: 'TAP', now: Date.now() });
  const skip = () => dispatch({ type: 'SKIP' });
  const cancel = () => dispatch({ type: 'CANCEL' });

  const done = state.phase === 'CONFIRMED';
  const message = messageFor(state, texts);
  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility?.(message);
  }, [message]);

  return (
    <Modal transparent animationType={gate.reduceMotion ? 'none' : 'fade'} visible onRequestClose={done ? undefined : cancel}>
      <View style={s.backdrop}>
        <View style={s.sheet} accessibilityViewIsModal>
          <View style={s.header}>
            <AppText variant="h2" style={{ flex: 1 }} accessibilityRole="header">
              {texts.title}
            </AppText>
            {!done && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${UI.skip} – zalicz bez zabawy`} onPress={skip} style={s.skip} hitSlop={10}>
                <Text style={[typography.bodyBold, { color: colors.accent }]}>{UI.skip}</Text>
              </Pressable>
            )}
          </View>

          {done ? (
            <View style={{ paddingVertical: spacing.lg }} accessibilityLiveRegion="polite">
              <AppText variant="bodyBold">{state.mechanic === 'BROKEN_BUTTON' ? texts.brokenFinal : texts.completed}</AppText>
              {submit.status === 'sending' && <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} />}
              {submit.status === 'error' && (
                <View style={{ marginTop: spacing.md }}>
                  <ErrorState error={submit.error} onRetry={send} />
                  <Button title="Zamknij" variant="ghost" onPress={() => onClose(false)} />
                </View>
              )}
            </View>
          ) : (
            <>
              <Body state={state} texts={texts} reduceMotion={gate.reduceMotion} onTap={tap} onAnswer={() => dispatch({ type: 'ANSWER', now: Date.now() })} />
              <Button title={UI.cancel} variant="ghost" small onPress={cancel} style={{ marginTop: spacing.md }} accessibilityLabel="Anuluj zaliczanie" />
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

function messageFor(s: GateState, x: GateTexts): string {
  if (s.phase === 'READY' && s.readyReason === 'LIMIT') return 'Dobra, wystarczy tego cyrku. Klikaj.';
  switch (s.mechanic) {
    case 'RUNAWAY':
      return s.step >= s.limits.runawayMoves ? x.runawayFinal : s.step > 0 ? x.dodge[(s.step - 1) % x.dodge.length] : '';
    case 'BROKEN_BUTTON':
      return s.step > 0 ? x.broken[Math.min(s.step, x.broken.length) - 1] : '';
    case 'INTERROGATION':
      return s.phase === 'READY' ? x.verdict : x.questions[Math.min(s.step, x.questions.length - 1)] ?? '';
    case 'CREDIBILITY':
      return s.phase === 'READY' ? x.credibilityResult : '';
    case 'STATS':
      return x.stats.join(' ');
  }
}

function Body({
  state,
  texts,
  reduceMotion,
  onTap,
  onAnswer,
}: {
  state: GateState;
  texts: GateTexts;
  reduceMotion: boolean;
  onTap: () => void;
  onAnswer: () => void;
}) {
  const msg = messageFor(state, texts);
  const ready = state.phase === 'READY';
  const Msg = msg ? (
    <AppText variant="bodyBold" style={{ marginBottom: spacing.md }} accessibilityLiveRegion="polite">
      {msg}
    </AppText>
  ) : null;

  if (state.mechanic === 'RUNAWAY' && !ready) return <Runaway state={state} msg={Msg} onTap={onTap} />;

  if (state.mechanic === 'INTERROGATION' && !ready)
    return (
      <View>
        <AppText variant="caption" dim>{`Pytanie ${state.step + 1} z ${state.limits.questions}`}</AppText>
        {Msg}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {UI.interrogationAnswers.map(a => (
            <Button key={a} title={a} variant="secondary" small onPress={onAnswer} />
          ))}
        </View>
      </View>
    );

  if (state.mechanic === 'CREDIBILITY' && !ready) return <Credibility state={state} texts={texts} reduceMotion={reduceMotion} />;

  return (
    <View>
      {state.mechanic === 'STATS' ? (
        <View style={{ marginBottom: spacing.md }}>
          {texts.stats.map((l, i) => (
            <AppText key={i} variant={i === texts.stats.length - 1 ? 'bodyBold' : 'body'} style={{ marginBottom: spacing.xs }}>
              {l}
            </AppText>
          ))}
          <AppText variant="caption" dim>
            {UI.statsDisclaimer}
          </AppText>
        </View>
      ) : (
        Msg
      )}
      <Button title={ready ? UI.confirmFinal : UI.done} onPress={onTap} />
    </View>
  );
}

function Runaway({ state, msg, onTap }: { state: GateState; msg: React.ReactNode; onTap: () => void }) {
  const [area, setArea] = useState({ w: 280, h: 220 });
  const pos = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const BTN_W = 150;
  const BTN_H = 50;

  useEffect(() => {
    const x = state.step === 0 || state.step >= state.limits.runawayMoves ? (area.w - BTN_W) / 2 : Math.random() * Math.max(0, area.w - BTN_W);
    const y = state.step === 0 || state.step >= state.limits.runawayMoves ? (area.h - BTN_H) / 2 : Math.random() * Math.max(0, area.h - BTN_H);
    Animated.spring(pos, { toValue: { x, y }, useNativeDriver: true, speed: 30, bounciness: 8 }).start();
  }, [state.step, area, pos, state.limits.runawayMoves]);

  return (
    <View>
      {msg}
      <View style={{ height: 220 }} onLayout={(e: LayoutChangeEvent) => setArea({ w: e.nativeEvent.layout.width, h: 220 })}>
        <Animated.View style={{ position: 'absolute', width: BTN_W, transform: pos.getTranslateTransform() }}>
          <Button title={UI.done} onPress={onTap} accessibilityHint="Przycisk ucieka kilka razy, potem da się kliknąć. Możesz też pominąć." />
        </Animated.View>
      </View>
    </View>
  );
}

function Credibility({ state, texts, reduceMotion }: { state: GateState; texts: GateTexts; reduceMotion: boolean }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!reduceMotion)
      Animated.timing(progress, { toValue: 1, duration: state.limits.credibilityMs, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
    const id = setInterval(() => setI(v => (v + 1) % texts.credibility.length), Math.max(400, state.limits.credibilityMs / texts.credibility.length));
    return () => clearInterval(id);
  }, [progress, reduceMotion, state.limits.credibilityMs, texts.credibility.length]);
  return (
    <View>
      <AppText variant="bodyBold" accessibilityLiveRegion="polite">
        {texts.credibility[i]}
      </AppText>
      {!reduceMotion && (
        <View style={s.track}>
          <Animated.View style={[s.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
        </View>
      )}
      <AppText variant="caption" dim style={{ marginTop: spacing.sm }}>
        {UI.credibilityDisclaimer}
      </AppText>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radii.lg, padding: spacing.lg, borderWidth: 2, borderColor: colors.primary },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  skip: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  track: { height: 10, backgroundColor: colors.surfaceAlt, borderRadius: 5, overflow: 'hidden', marginTop: spacing.md },
  fill: { height: 10, backgroundColor: colors.accent },
});
