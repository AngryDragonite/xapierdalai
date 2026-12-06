/**
 * Fake anti-cheat (spec §11) – PURE state machine, no React. The UI only renders state and dispatches events.
 *
 * Invariants (unit-tested):
 *  - a gate emits `confirm: true` AT MOST ONCE, after which every event is a no-op;
 *  - SKIP always confirms immediately; CANCEL never confirms;
 *  - bounded: after `maxAttempts` taps/answers or `maxDurationMs` the confirm button is unlocked (READY);
 *  - reduce motion / screen reader → never the moving-button mechanic;
 *  - stats confrontation only when real numbers exist.
 * No XP is involved anywhere – only the final confirm triggers the single API call (with one clientOpId).
 */
import { PROVISIONAL_ANTI_CHEAT_LIMITS } from '../../state/provisional';

export type Mechanic = 'RUNAWAY' | 'BROKEN_BUTTON' | 'INTERROGATION' | 'CREDIBILITY' | 'STATS';
export const ALL_MECHANICS: Mechanic[] = ['RUNAWAY', 'BROKEN_BUTTON', 'INTERROGATION', 'CREDIBILITY', 'STATS'];

export interface GateLimits {
  runawayMoves: number;
  brokenSteps: number;
  questions: number;
  credibilityMs: number;
  maxAttempts: number;
  maxDurationMs: number;
}

/** CHALLENGE = gag running; READY = final confirm button unlocked; CONFIRMED / CANCELLED = terminal. */
export type GatePhase = 'CHALLENGE' | 'READY' | 'CONFIRMED' | 'CANCELLED';

export interface GateState {
  mechanic: Mechanic;
  phase: GatePhase;
  /** mechanic-specific progress: dodges / fake replies / answered questions */
  step: number;
  /** taps + answers while in CHALLENGE */
  attempts: number;
  startedAt: number;
  limits: GateLimits;
  /** why READY was reached – 'LIMIT' when a hard cap kicked in */
  readyReason: 'MECHANIC' | 'LIMIT' | null;
}

export type GateEvent =
  | { type: 'TAP'; now: number }
  | { type: 'ANSWER'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'SKIP' }
  | { type: 'CANCEL' };

export interface GateTransition {
  state: GateState;
  /** true exactly once per gate: the caller performs the single API call now */
  confirm: boolean;
}

export interface ChooseOptions {
  enabled: boolean;
  probability: number;
  reduceMotion: boolean;
  screenReader: boolean;
  hasStats: boolean;
  rng?: () => number;
}

export function availableMechanics(o: Pick<ChooseOptions, 'reduceMotion' | 'screenReader' | 'hasStats'>): Mechanic[] {
  return ALL_MECHANICS.filter(m => {
    if (m === 'RUNAWAY' && (o.reduceMotion || o.screenReader)) return false;
    if (m === 'STATS' && !o.hasStats) return false;
    return true;
  });
}

/** Returns null = no gag this time (complete directly). */
export function chooseMechanic(o: ChooseOptions): Mechanic | null {
  const rng = o.rng ?? Math.random;
  if (!o.enabled || !(o.probability > 0)) return null;
  if (rng() >= o.probability) return null;
  const pool = availableMechanics(o);
  if (!pool.length) return null;
  return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
}

export function defaultLimits(rng: () => number = Math.random): GateLimits {
  const L = PROVISIONAL_ANTI_CHEAT_LIMITS;
  const span = Math.max(0, L.questionsMax - L.questionsMin);
  return {
    runawayMoves: L.runawayMoves,
    brokenSteps: L.brokenSteps,
    questions: L.questionsMin + Math.min(span, Math.floor(rng() * (span + 1))),
    credibilityMs: L.credibilityMs,
    maxAttempts: L.maxAttempts,
    maxDurationMs: L.maxDurationMs,
  };
}

export function initGate(mechanic: Mechanic, limits: GateLimits, now: number): GateState {
  return {
    mechanic,
    // stats confrontation is just a message: confirm is available right away
    phase: mechanic === 'STATS' ? 'READY' : 'CHALLENGE',
    step: 0,
    attempts: 0,
    startedAt: now,
    limits,
    readyReason: mechanic === 'STATS' ? 'MECHANIC' : null,
  };
}

const isTerminal = (s: GateState) => s.phase === 'CONFIRMED' || s.phase === 'CANCELLED';
const ready = (s: GateState, reason: 'MECHANIC' | 'LIMIT'): GateState => ({ ...s, phase: 'READY', readyReason: reason });
const confirmed = (s: GateState): GateTransition => ({ state: { ...s, phase: 'CONFIRMED' }, confirm: true });
const same = (s: GateState): GateTransition => ({ state: s, confirm: false });

export function gateReducer(s: GateState, e: GateEvent): GateTransition {
  if (isTerminal(s)) return same(s);
  if (e.type === 'SKIP') return confirmed(s);
  if (e.type === 'CANCEL') return { state: { ...s, phase: 'CANCELLED' }, confirm: false };

  const elapsed = e.now - s.startedAt;
  // hard time cap – applies to every event carrying a clock
  if (s.phase === 'CHALLENGE' && elapsed >= s.limits.maxDurationMs) {
    const r = ready(s, 'LIMIT');
    return e.type === 'TAP' ? confirmed(r) : same(r);
  }

  if (e.type === 'TICK') {
    if (s.phase === 'CHALLENGE' && s.mechanic === 'CREDIBILITY' && elapsed >= s.limits.credibilityMs) return same(ready(s, 'MECHANIC'));
    return same(s);
  }

  if (s.phase === 'READY') return e.type === 'TAP' ? confirmed(s) : same(s);

  // phase CHALLENGE
  const attempts = s.attempts + 1;
  const base = { ...s, attempts };
  switch (s.mechanic) {
    case 'RUNAWAY':
    case 'BROKEN_BUTTON': {
      if (e.type !== 'TAP') return same(s);
      const max = s.mechanic === 'RUNAWAY' ? s.limits.runawayMoves : s.limits.brokenSteps;
      // the gag is over (or the attempt cap hit): this tap is the real one
      if (s.step >= max || s.attempts >= s.limits.maxAttempts) return confirmed(base);
      const next = { ...base, step: s.step + 1 };
      return same(attempts >= s.limits.maxAttempts ? ready(next, 'LIMIT') : next);
    }
    case 'INTERROGATION': {
      if (e.type !== 'ANSWER') return same(s);
      const next = { ...base, step: s.step + 1 }; // any answer passes
      if (next.step >= s.limits.questions) return same(ready(next, 'MECHANIC'));
      return same(attempts >= s.limits.maxAttempts ? ready(next, 'LIMIT') : next);
    }
    case 'CREDIBILITY': {
      // impatient taps during the fake analysis only count toward the attempt cap
      return same(attempts >= s.limits.maxAttempts ? ready(base, 'LIMIT') : base);
    }
    default:
      return same(s);
  }
}
