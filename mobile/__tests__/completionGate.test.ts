import {
  ALL_MECHANICS,
  availableMechanics,
  chooseMechanic,
  gateReducer,
  initGate,
  type GateEvent,
  type GateLimits,
  type GateState,
  type Mechanic,
} from '../src/components/antiCheat/machine';

const limits: GateLimits = { runawayMoves: 4, brokenSteps: 3, questions: 3, credibilityMs: 2000, maxAttempts: 8, maxDurationMs: 20000 };

function run(state: GateState, events: GateEvent[]) {
  let confirms = 0;
  let s = state;
  for (const e of events) {
    const tr = gateReducer(s, e);
    if (tr.confirm) confirms++;
    s = tr.state;
  }
  return { s, confirms };
}

/** deterministic PRNG */
function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

describe('chooseMechanic', () => {
  test('disabled or roll above probability → no gate', () => {
    expect(chooseMechanic({ enabled: false, probability: 1, reduceMotion: false, screenReader: false, hasStats: true })).toBeNull();
    expect(chooseMechanic({ enabled: true, probability: 0.15, reduceMotion: false, screenReader: false, hasStats: true, rng: () => 0.5 })).toBeNull();
    expect(chooseMechanic({ enabled: true, probability: 0, reduceMotion: false, screenReader: false, hasStats: true, rng: () => 0 })).toBeNull();
  });

  test('reduce motion / screen reader never get the moving button', () => {
    const rnd = mulberry(1);
    for (let i = 0; i < 2000; i++) {
      const m1 = chooseMechanic({ enabled: true, probability: 1, reduceMotion: true, screenReader: false, hasStats: true, rng: rnd });
      const m2 = chooseMechanic({ enabled: true, probability: 1, reduceMotion: false, screenReader: true, hasStats: true, rng: rnd });
      expect(m1).not.toBe('RUNAWAY');
      expect(m2).not.toBe('RUNAWAY');
      expect(m1).not.toBeNull();
    }
    expect(availableMechanics({ reduceMotion: true, screenReader: false, hasStats: true })).not.toContain('RUNAWAY');
  });

  test('stats confrontation only with real stats', () => {
    expect(availableMechanics({ reduceMotion: false, screenReader: false, hasStats: false })).not.toContain('STATS');
    const rnd = mulberry(7);
    for (let i = 0; i < 1000; i++)
      expect(chooseMechanic({ enabled: true, probability: 1, reduceMotion: false, screenReader: false, hasStats: false, rng: rnd })).not.toBe('STATS');
  });
});

describe('gate state machine', () => {
  const taps = (n: number, now = 1000): GateEvent[] => Array.from({ length: n }, (_, i) => ({ type: 'TAP', now: now + i }));

  test('running-away button: dodges N times, then exactly one confirm', () => {
    const { s, confirms } = run(initGate('RUNAWAY', limits, 0), taps(limits.runawayMoves));
    expect(confirms).toBe(0);
    expect(s.step).toBe(limits.runawayMoves);
    const r = run(s, taps(5, 2000));
    expect(r.confirms).toBe(1); // more taps (double tap) never re-confirm
    expect(r.s.phase).toBe('CONFIRMED');
  });

  test('broken button: Serio? → Nie oszukuj → I mam Ci uwierzyć? → confirm', () => {
    const r = run(initGate('BROKEN_BUTTON', limits, 0), taps(3));
    expect(r.confirms).toBe(0);
    expect(r.s.step).toBe(3);
    expect(run(r.s, taps(3, 50)).confirms).toBe(1);
  });

  test('interrogation: any answers pass, then confirm', () => {
    const answers: GateEvent[] = Array.from({ length: limits.questions }, (_, i) => ({ type: 'ANSWER', now: i }));
    const r = run(initGate('INTERROGATION', limits, 0), answers);
    expect(r.s.phase).toBe('READY');
    expect(run(r.s, taps(2, 100)).confirms).toBe(1);
  });

  test('credibility analysis unlocks after its duration', () => {
    let r = run(initGate('CREDIBILITY', limits, 0), [{ type: 'TICK', now: 500 }, { type: 'TAP', now: 600 }]);
    expect(r.s.phase).toBe('CHALLENGE');
    expect(r.confirms).toBe(0);
    r = run(r.s, [{ type: 'TICK', now: 2000 }, ...taps(3, 2100)]);
    expect(r.confirms).toBe(1);
  });

  test('stats confrontation is immediately confirmable', () => {
    expect(run(initGate('STATS', limits, 0), taps(2)).confirms).toBe(1);
  });

  test('skip always confirms once; cancel never confirms', () => {
    for (const m of ALL_MECHANICS) {
      expect(run(initGate(m, limits, 0), [{ type: 'SKIP' }, { type: 'SKIP' }, ...taps(10)]).confirms).toBe(1);
      expect(run(initGate(m, limits, 0), [{ type: 'CANCEL' }, { type: 'SKIP' }, ...taps(10)]).confirms).toBe(0);
    }
  });

  test('max attempts: misconfigured long gags are still bounded', () => {
    const long: GateLimits = { ...limits, runawayMoves: 1000, brokenSteps: 1000, questions: 1000, credibilityMs: 1e9 };
    for (const m of ['RUNAWAY', 'BROKEN_BUTTON', 'CREDIBILITY'] as Mechanic[]) {
      const r = run(initGate(m, long, 0), taps(long.maxAttempts + 1));
      expect(r.confirms).toBe(1);
    }
    const answers: GateEvent[] = Array.from({ length: long.maxAttempts }, (_, i) => ({ type: 'ANSWER', now: i }));
    const r = run(initGate('INTERROGATION', long, 0), [...answers, ...taps(1, 100)]);
    expect(r.confirms).toBe(1);
  });

  test('max duration unlocks confirm', () => {
    for (const m of ALL_MECHANICS) {
      const r = run(initGate(m, { ...limits, credibilityMs: 1e9 }, 0), [{ type: 'TICK', now: limits.maxDurationMs }]);
      expect(r.s.phase).toBe(m === 'STATS' ? 'READY' : 'READY');
      expect(run(r.s, taps(1, limits.maxDurationMs + 1)).confirms).toBe(1);
    }
  });

  test('fuzz: any event sequence yields at most one confirm; tapping always ends in exactly one', () => {
    const rnd = mulberry(42);
    const types: GateEvent['type'][] = ['TAP', 'ANSWER', 'TICK', 'SKIP', 'CANCEL'];
    for (let i = 0; i < 3000; i++) {
      const m = ALL_MECHANICS[Math.floor(rnd() * ALL_MECHANICS.length)];
      let now = 0;
      const events: GateEvent[] = Array.from({ length: Math.floor(rnd() * 30) }, () => {
        now += Math.floor(rnd() * 1500);
        const type = types[Math.floor(rnd() * (rnd() < 0.9 ? 3 : 5))];
        return type === 'SKIP' || type === 'CANCEL' ? { type } : { type, now };
      });
      const r = run(initGate(m, limits, 0), events);
      expect(r.confirms).toBeLessThanOrEqual(1);
      if (r.s.phase !== 'CANCELLED') {
        // finishing by tapping (answering where needed) within the hard cap always confirms exactly once
        const finish: GateEvent[] = [];
        for (let k = 0; k < limits.maxAttempts + 2; k++) finish.push({ type: 'ANSWER', now: now + k }, { type: 'TAP', now: now + k });
        finish.push({ type: 'TICK', now: now + limits.maxDurationMs }, { type: 'TAP', now: now + limits.maxDurationMs + 1 });
        const total = r.confirms + run(r.s, finish).confirms;
        expect(total).toBe(1);
      }
    }
  });
});
